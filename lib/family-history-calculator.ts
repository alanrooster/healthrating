/**
 * Family History Risk Calculator
 *
 * Family history is one of the strongest non-modifiable risk factors for
 * many chronic diseases. This module captures first-degree relative
 * (parents, siblings, children) and second-degree relative history for
 * the most common heritable conditions, and how long parents and grandparents lived.
 *
 * Sources:
 * - American Heart Association: family history of premature CVD
 * - NCI/CDC: family history and cancer risk
 * - ADA: type 2 diabetes family risk multipliers
 * - Cannon-Albright et al. 2019 (Neurology): Alzheimer's risk with affected relatives (RR 1.73
 *   with one first-degree relative, 3.98 with two or more)
 *
 * Family longevity:
 * - Parents: among 186,151 UK Biobank adults aged 55-73, all-cause mortality was 16% lower for
 *   each decade their mother lived beyond 70 and 17% lower for each decade their father did,
 *   after adjusting for education, income, smoking, alcohol, activity and BMI (Atkins et al.,
 *   J Am Coll Cardiol 2016). The US Health and Retirement Study found 19% and 14%, and no link
 *   with how long parents-in-law lived, so the advantage comes with one's own parents, not with
 *   the household shared as an adult (Dutta et al., J Gerontol A 2013).
 * - Grandparents: in two pedigree databases covering 314,819 people, one aunt or uncle among the
 *   longest-lived 10% of their generation (a second-degree relative, like a grandparent) went
 *   with 4% lower mortality and two or more with 8-16%. Two parents among the longest-lived 10%
 *   went with 27-31% lower mortality, the largest advantage in that study (van den Berg et al.,
 *   Nat Commun 2019).
 * - Adult mortality rises about 10% with each year of age, so a hazard ratio h is worth about
 *   10 x ln(h) years of age (Spiegelhalter, BMC Med Inform Decis Mak 2016).
 *
 * Score interpretation: 100 = no notable family history, lower = more risk. Long-lived relatives
 * win points back and parents who died early take points off.
 * NOTE: Family history identifies risk but does NOT determine outcomes;
 * many cancers and CVD events occur in people without a family history.
 */

export type FamilyRelation = "none" | "second-degree" | "first-degree" | "multiple-or-early"

/** How long a biological parent lived, or their age now if they are alive */
export type ParentLifespan = "alive-under-80" | "under-70" | "70-79" | "80-89" | "90-plus" | "unsure"

/** How many of the four grandparents lived to 90 or more */
export type LongLivedGrandparents = "none" | "one" | "two" | "three-plus" | "unsure"

export interface FamilyHistoryAnswers {
  heartDisease: FamilyRelation       // CVD, heart attack, stroke
  hypertension: FamilyRelation
  diabetes: FamilyRelation             // type 2
  cancerBreast: FamilyRelation
  cancerColon: FamilyRelation
  cancerOther: FamilyRelation          // any other cancer
  alzheimers: FamilyRelation
  mentalHealth: FamilyRelation         // depression, bipolar, schizophrenia
  autoimmune: FamilyRelation           // RA, lupus, MS, IBD, etc.

  // Family longevity (optional: answers saved before these questions existed don't have them)
  motherLifespan?: ParentLifespan
  fatherLifespan?: ParentLifespan
  grandparentsOver90?: LongLivedGrandparents
}

type FamilyLongevityKey = "motherLifespan" | "fatherLifespan" | "grandparentsOver90"

/** The nine conditions asked about */
export type FamilyConditionKey = Exclude<keyof FamilyHistoryAnswers, FamilyLongevityKey>

export interface FamilyLongevity {
  /** All-cause mortality against a family with typical lifespans (below 1 = longer-lived family) */
  hazardRatio: number
  /** The same effect in years of life expectancy at age 40; negative for a shorter-lived family */
  years: number
}

export interface FamilyHistoryResult {
  overallScore: number
  riskFactors: { condition: string; relation: FamilyRelation; impact: string }[]
  recommendations: string[]
  /** Absent when no longevity question was answered, and in results saved before they existed */
  longevity?: FamilyLongevity & {
    band: "longer" | "typical" | "shorter"
    /** Points the score gained, or lost when negative, once it is kept between 0 and 100 */
    points: number
  }
}

const RELATION_PENALTY: Record<FamilyRelation, number> = {
  none: 0,
  "second-degree": 4,
  "first-degree": 10,
  "multiple-or-early": 18, // multiple affected relatives or onset < age 55
}

// Atkins 2016: HR 0.84 per decade the mother lived beyond 70 and 0.83 for the father. The weaker
// of the two is used for both parents.
const HAZARD_PER_PARENT_DECADE = 0.84

// The age each answer stands for. Deaths before 70 count as 70, where the measured trend starts,
// and people who reach 90 live to about 94 on average. A living parent under 80 says nothing
// yet, so that answer and "unsure" aren't counted.
const PARENT_ANSWER_AGE: Partial<Record<ParentLifespan, number>> = {
  "under-70": 70,
  "70-79": 75,
  "80-89": 85,
  "90-plus": 94,
}

// How long a typical parent lived: 30 plus life expectancy at 30 in the WHO life tables, averaged
// over 12 high-income countries and over 2000 and 2010, when most parents of today's 50- to
// 80-year-olds died (men 76.8 and 79.1, women 82.1 and 83.8). An approximation: it is lower in
// countries with shorter lives and for older generations.
const TYPICAL_PARENT_AGE = { father: 78, mother: 83 }

// van den Berg 2019: HR 0.96 with one long-lived second-degree relative, 0.92 (Utah) and 0.84
// (Zeeland) with two or more. Reaching 90 stands in for "the longest-lived 10% of their generation".
const HAZARD_PER_LONG_LIVED_GRANDPARENT = 0.96
const LONG_LIVED_GRANDPARENTS: Partial<Record<LongLivedGrandparents, number>> = {
  none: 0,
  one: 1,
  two: 2,
  "three-plus": 3,
}

// van den Berg 2019: two long-lived parents, HR 0.69, the largest advantage in that study
const MIN_FAMILY_HAZARD = 0.69

// Spiegelhalter 2016: years of age = 10 x ln(hazard ratio)
const YEARS_PER_LOG_HAZARD = 10

// Each year of life expectancy the family's lifespans add or cost moves this score by 4 points:
// at most 15 either way, a little more than one first-degree relative with a condition costs
const SCORE_POINTS_PER_YEAR = 4
// Under three-quarters of a year either way, the family's lifespans count as typical and change
// nothing: a father who died at 70-79, a mother who reached 80-89, or one grandparent past 90
const TYPICAL_LONGEVITY_YEARS = 0.75

const CONDITIONS: { key: FamilyConditionKey; label: string; weight: number; recommendation: string }[] = [
  {
    key: "heartDisease",
    label: "Heart disease, heart attack, or stroke",
    weight: 1.2,
    recommendation: "Discuss earlier and more frequent cardiovascular screening with your doctor.",
  },
  {
    key: "hypertension",
    label: "High blood pressure",
    weight: 0.8,
    recommendation: "Monitor blood pressure regularly; lifestyle factors (diet, exercise, sleep) have outsized impact.",
  },
  {
    key: "diabetes",
    label: "Type 2 diabetes",
    weight: 1.0,
    recommendation: "Get periodic HbA1c testing; weight management and exercise dramatically lower risk.",
  },
  {
    key: "cancerBreast",
    label: "Breast or ovarian cancer",
    weight: 1.0,
    recommendation: "Consider genetic counseling (BRCA testing) if multiple affected relatives or early onset.",
  },
  {
    key: "cancerColon",
    label: "Colorectal cancer",
    weight: 1.0,
    recommendation: "Begin colon cancer screening earlier than age 45 if a first-degree relative was affected.",
  },
  {
    key: "cancerOther",
    label: "Other cancers",
    weight: 0.7,
    recommendation: "Note pattern and ages; share with primary care for tailored screening.",
  },
  {
    key: "alzheimers",
    label: "Alzheimer's or dementia",
    weight: 0.8,
    recommendation: "Lifestyle factors (exercise, sleep, social/cognitive engagement) significantly modify risk.",
  },
  {
    key: "mentalHealth",
    label: "Depression, bipolar, or schizophrenia",
    weight: 0.6,
    recommendation: "Family history raises risk; early awareness and proactive mental health care help most.",
  },
  {
    key: "autoimmune",
    label: "Autoimmune conditions",
    weight: 0.5,
    recommendation: "Be alert to early symptoms; some autoimmune conditions cluster in families.",
  },
]

/**
 * How the lifespans of parents and grandparents move all-cause mortality. Returns null until at
 * least one longevity question has an answer that counts. The life expectancy estimate reads it
 * too.
 */
export function calculateFamilyLongevity(
  answers: Pick<FamilyHistoryAnswers, "motherLifespan" | "fatherLifespan" | "grandparentsOver90">,
): FamilyLongevity | null {
  // Saved answers come back from browser storage, so anything that isn't a known option is skipped
  const parentDecades = (
    [
      [answers.motherLifespan, TYPICAL_PARENT_AGE.mother],
      [answers.fatherLifespan, TYPICAL_PARENT_AGE.father],
    ] as const
  ).flatMap(([answer, typicalAge]) => {
    const age = PARENT_ANSWER_AGE[answer ?? "unsure"]
    return typeof age === "number" ? [(age - typicalAge) / 10] : []
  })
  const grandparentCount = LONG_LIVED_GRANDPARENTS[answers.grandparentsOver90 ?? "unsure"]
  const longLivedGrandparents = typeof grandparentCount === "number" ? grandparentCount : undefined
  if (parentDecades.length === 0 && longLivedGrandparents === undefined) return null

  const decades = parentDecades.reduce((sum, value) => sum + value, 0)
  const hazardRatio = Math.max(
    MIN_FAMILY_HAZARD,
    HAZARD_PER_PARENT_DECADE ** decades * HAZARD_PER_LONG_LIVED_GRANDPARENT ** (longLivedGrandparents ?? 0),
  )
  const years = YEARS_PER_LOG_HAZARD * Math.log(1 / hazardRatio)
  return Math.abs(years) < TYPICAL_LONGEVITY_YEARS ? { hazardRatio: 1, years: 0 } : { hazardRatio, years }
}

export function calculateFamilyHistory(answers: FamilyHistoryAnswers): FamilyHistoryResult {
  let totalPenalty = 0
  const riskFactors: { condition: string; relation: FamilyRelation; impact: string }[] = []
  const recommendations: string[] = []

  for (const c of CONDITIONS) {
    const relation = answers[c.key]
    const penalty = RELATION_PENALTY[relation] * c.weight
    totalPenalty += penalty
    if (relation !== "none") {
      const impactLabel =
        relation === "second-degree"
          ? "Second-degree relative (grandparent, aunt/uncle, etc.)"
          : relation === "first-degree"
            ? "First-degree relative (parent, sibling, child)"
            : "Multiple relatives or early onset"
      riskFactors.push({ condition: c.label, relation, impact: impactLabel })
      recommendations.push(c.recommendation)
    }
  }

  const conditionScore = Math.max(0, Math.min(100, Math.round(100 - totalPenalty)))
  const familyLongevity = calculateFamilyLongevity(answers)
  const longevityPoints = familyLongevity ? Math.round(familyLongevity.years * SCORE_POINTS_PER_YEAR) : 0
  const overallScore = Math.max(0, Math.min(100, conditionScore + longevityPoints))
  const longevity: FamilyHistoryResult["longevity"] = familyLongevity
    ? {
        ...familyLongevity,
        band: familyLongevity.years > 0 ? "longer" : familyLongevity.years < 0 ? "shorter" : "typical",
        points: overallScore - conditionScore,
      }
    : undefined

  if (riskFactors.length === 0) {
    recommendations.push("No significant family history reported. Continue routine preventive care appropriate for your age.")
  } else {
    recommendations.push("Share your family history with your primary care provider; it may inform earlier or more frequent screening.")
  }
  if (answers.motherLifespan === "under-70" || answers.fatherLifespan === "under-70") {
    recommendations.push("Tell your doctor that a parent died before 70 and what they died of: it can bring heart and cancer checks forward.")
  }
  if (longevity?.band === "longer") {
    recommendations.push("Long-lived relatives are an advantage, not a guarantee: daily smoking alone costs more years than the longest-lived family adds.")
  }

  return { overallScore, riskFactors, recommendations, longevity }
}
