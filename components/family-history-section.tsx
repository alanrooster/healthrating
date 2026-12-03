"use client"

import { useState, useEffect } from "react"
import { Dna, AlertTriangle, CheckCircle2, Hourglass } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  calculateFamilyHistory,
  type FamilyConditionKey,
  type FamilyHistoryAnswers,
  type FamilyHistoryResult,
  type FamilyRelation,
  type LongLivedGrandparents,
  type ParentLifespan,
} from "@/lib/family-history-calculator"
import { getScoreColor } from "@/lib/health-score"

interface FamilyHistorySectionProps {
  onResult: (score: number) => void
  storedResult?: FamilyHistoryResult | null
  onStoreResult?: (result: FamilyHistoryResult) => void
  onRetake?: () => void
  storedInputs?: FamilyHistoryAnswers | null
  onStoreInputs?: (inputs: FamilyHistoryAnswers) => void
}

const DEFAULT_ANSWERS: FamilyHistoryAnswers = {
  heartDisease: "none",
  hypertension: "none",
  diabetes: "none",
  cancerBreast: "none",
  cancerColon: "none",
  cancerOther: "none",
  alzheimers: "none",
  mentalHealth: "none",
  autoimmune: "none",
  motherLifespan: "unsure",
  fatherLifespan: "unsure",
  grandparentsOver90: "unsure",
}

interface Option {
  value: string
  label: string
}

const RELATION_OPTIONS: { value: FamilyRelation; label: string }[] = [
  { value: "none", label: "No known family history" },
  { value: "second-degree", label: "Second-degree relative (grandparent, aunt/uncle)" },
  { value: "first-degree", label: "First-degree relative (parent, sibling, child)" },
  { value: "multiple-or-early", label: "Multiple relatives or early onset (under age 55)" },
]

const PARENT_OPTIONS: { value: ParentLifespan; label: string }[] = [
  { value: "unsure", label: "Not sure, or prefer not to say" },
  { value: "alive-under-80", label: "Alive and under 80" },
  { value: "under-70", label: "Died before 70" },
  { value: "70-79", label: "Died at 70-79" },
  { value: "80-89", label: "Lived to 80-89, or is that age now" },
  { value: "90-plus", label: "Lived to 90 or more, or is that age now" },
]

const GRANDPARENT_OPTIONS: { value: LongLivedGrandparents; label: string }[] = [
  { value: "unsure", label: "Not sure" },
  { value: "none", label: "None" },
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
  { value: "three-plus", label: "Three or four" },
]

const CONDITION_QUESTIONS: { id: FamilyConditionKey; label: string }[] = [
  { id: "heartDisease", label: "Heart disease, heart attack, or stroke" },
  { id: "hypertension", label: "High blood pressure (hypertension)" },
  { id: "diabetes", label: "Type 2 diabetes" },
  { id: "cancerBreast", label: "Breast or ovarian cancer" },
  { id: "cancerColon", label: "Colorectal cancer" },
  { id: "cancerOther", label: "Other cancers" },
  { id: "alzheimers", label: "Alzheimer's disease or dementia" },
  { id: "mentalHealth", label: "Depression, bipolar, or schizophrenia" },
  { id: "autoimmune", label: "Autoimmune conditions (RA, lupus, MS, IBD)" },
]

const LONGEVITY_QUESTIONS: {
  id: "motherLifespan" | "fatherLifespan" | "grandparentsOver90"
  label: string
  options: Option[]
}[] = [
  { id: "motherLifespan", label: "How long did your mother live?", options: PARENT_OPTIONS },
  { id: "fatherLifespan", label: "How long did your father live?", options: PARENT_OPTIONS },
  {
    id: "grandparentsOver90",
    label: "How many of your four grandparents lived to 90 or more?",
    options: GRANDPARENT_OPTIONS,
  },
]

const LONGEVITY_HINT_ID = "family-longevity-hint"

function SelectQuestion({
  id,
  label,
  value,
  options,
  describedBy,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: Option[]
  describedBy?: string
  onChange: (value: string) => void
}) {
  const triggerId = `family-${id}`
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={triggerId} className="text-foreground">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={triggerId} aria-describedby={describedBy}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function FamilyHistorySection({ onResult, storedResult, onStoreResult, onRetake, storedInputs, onStoreInputs }: FamilyHistorySectionProps) {
  // Answers saved before the longevity questions existed don't have them
  const [answers, setAnswers] = useState<FamilyHistoryAnswers>({ ...DEFAULT_ANSWERS, ...storedInputs })
  const [result, setResult] = useState<FamilyHistoryResult | null>(storedResult ?? null)

  useEffect(() => {
    onStoreInputs?.(answers)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers])

  function update(id: keyof FamilyHistoryAnswers, value: string) {
    setAnswers((prev) => ({ ...prev, [id]: value }))
  }

  function handleCalculate() {
    const r = calculateFamilyHistory(answers)
    setResult(r)
    onStoreResult?.(r)
    onResult(r.overallScore)
  }

  function handleRetake() {
    setResult(null)
    onRetake?.()
  }

  if (result) {
    return <FamilyHistoryResults result={result} onRetake={handleRetake} />
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <Dna aria-hidden="true" className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle>Family Medical History</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Family history identifies genetic and shared-environment risk for major chronic conditions.
                It informs screening decisions but does not determine outcomes.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <section aria-labelledby="family-conditions-heading" className="flex flex-col gap-5">
            <h3 id="family-conditions-heading" className="text-sm font-semibold text-foreground">
              Conditions in your family
            </h3>
            {CONDITION_QUESTIONS.map((q) => (
              <SelectQuestion
                key={q.id}
                id={q.id}
                label={q.label}
                value={answers[q.id]}
                options={RELATION_OPTIONS}
                onChange={(value) => update(q.id, value)}
              />
            ))}
          </section>

          <Separator />

          <section aria-labelledby="family-longevity-heading" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h3 id="family-longevity-heading" className="text-sm font-semibold text-foreground">
                How long your relatives lived
              </h3>
              <p id={LONGEVITY_HINT_ID} className="text-sm leading-relaxed text-muted-foreground">
                Long-lived parents and grandparents raise your own odds. Count biological relatives only. If a
                relative died in an accident, from violence or in war, choose &quot;Not sure&quot;: those deaths
                say nothing about inherited longevity.
              </p>
            </div>
            {LONGEVITY_QUESTIONS.map((q) => (
              <SelectQuestion
                key={q.id}
                id={q.id}
                label={q.label}
                value={answers[q.id] ?? "unsure"}
                options={q.options}
                describedBy={LONGEVITY_HINT_ID}
                onChange={(value) => update(q.id, value)}
              />
            ))}
          </section>

          <Button onClick={handleCalculate} className="self-start">
            Assess Family History
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

type LongevityResult = NonNullable<FamilyHistoryResult["longevity"]>

function describeLongevity({ band, hazardRatio, points }: LongevityResult): { title: string; detail: string } {
  const percent = Math.round(Math.abs(1 - hazardRatio) * 100)
  if (band === "longer") {
    return {
      title: "Longer-lived family",
      detail: `Your relatives' lifespans go with about ${percent}% lower mortality than in a typical family. ${
        points > 0
          ? `That adds ${points} ${points === 1 ? "point" : "points"} to this score and raises your life expectancy estimate.`
          : "This score has no points left to win back, but your life expectancy estimate goes up."
      }`,
    }
  }
  if (band === "shorter") {
    return {
      title: "Shorter-lived parents",
      detail: `Your parents' lifespans go with about ${percent}% higher mortality than in a typical family. ${
        points < 0
          ? `That takes ${-points} ${points === -1 ? "point" : "points"} off this score and lowers your life expectancy estimate.`
          : "That lowers your life expectancy estimate."
      } It is a reason to keep your checks up to date, not a forecast.`,
    }
  }
  return {
    title: "Typical family lifespans",
    detail:
      "Taken together, your relatives' lifespans are close to typical for their generation, so they don't change this score or your life expectancy estimate.",
  }
}

// Shown for results saved before the longevity questions existed, and when every answer is "Not sure"
const LONGEVITY_NOT_COUNTED = {
  title: "Not counted yet",
  detail:
    "You haven't said how long your parents and grandparents lived. Retake this assessment and answer the three questions at the end to include it in your score and your life expectancy estimate.",
}

function FamilyHistoryResults({ result }: { result: FamilyHistoryResult; onRetake: () => void }) {
  const { overallScore, riskFactors, recommendations, longevity } = result
  const isGood = overallScore >= 80
  const longevitySummary = longevity ? describeLongevity(longevity) : LONGEVITY_NOT_COUNTED

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Dna aria-hidden="true" className="h-5 w-5 text-primary" />
            Family History Score
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 rounded-lg border border-border p-6">
            <span className="text-5xl font-bold" style={{ color: getScoreColor(overallScore) }}>
              {overallScore}
            </span>
            <span className="text-sm text-muted-foreground">
              {isGood ? "Lower-than-average inherited risk profile" : "Family history suggests elevated risk for some conditions"}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">Family Longevity</h3>
            <div className="flex items-start gap-3 rounded-lg border border-border p-3">
              <Hourglass aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">{longevitySummary.title}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">{longevitySummary.detail}</span>
              </div>
            </div>
          </div>

          {riskFactors.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">Identified Risk Areas</h3>
              {riskFactors.map((rf, i) => (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--accent))]" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-foreground">{rf.condition}</span>
                    <span className="text-xs text-muted-foreground">{rf.impact}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {recommendations.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">Recommendations</h3>
              {recommendations.map((r, i) => (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="text-sm text-muted-foreground">{r}</span>
                </div>
              ))}
            </div>
          )}

        </CardContent>
      </Card>
    </div>
  )
}
