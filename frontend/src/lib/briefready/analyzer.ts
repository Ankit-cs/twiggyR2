import {
  BriefAnalysis,
  ClientQuestion,
  DeliverableItem,
  ReadinessMetrics,
  RequirementCategory,
  RequirementItem,
  RiskLevel,
  StructuredBrief,
  VagueTermFlag,
} from "@/types/briefready";
import { detectPiiWarnings, runDeterministicScanner } from "./scanner";
import { verifyRequirementItems } from "./verifier";
import { detectClientLanguage } from "./language";

export const GUIDED_DEFAULTS: Partial<Record<RequirementCategory, string[]>> = {
  deliverables: [
    "5-page responsive marketing website (Home, About, Services, Pricing, Contact)",
    "Landing page + waitlist signup form",
    "Full-stack web app MVP with auth & dashboard",
  ],
  timeline: [
    "4 weeks from deposit & asset handover",
    "2-week sprint for v1 launch",
    "6 weeks with staging review at Week 3",
  ],
  budget: [
    "Fixed-price milestone split (50% upfront, 50% on sign-off)",
    "$2,500 – $4,000 fixed scope for v1",
    "₹35,000 – ₹60,000 fixed scope for v1",
  ],
  content: [
    "Client provides final copy, logos, and product photos before kick-off",
    "Placeholder copy for v1; client swaps via CMS",
  ],
  acceptance: [
    "Approved on staging URL + Lighthouse mobile >= 90 + zero P0 bugs",
    "Deployed to client Vercel/domain with 7-day post-launch support",
  ],
  constraints: [
    "English primary language; mobile-first responsive layout",
    "Client owns domain, hosting, and third-party API accounts",
  ],
};

export const MAX_INPUT_CHARS = 10_000;
export const TBC = "To be confirmed";

const RISK_SCORE: Record<RiskLevel, number> = {
  high: 30,
  medium: 20,
  low: 10,
};

const MISSING_DECISION_TEMPLATES: Array<{
  category: RequirementCategory;
  label: string;
  risk: RiskLevel;
  question: string;
  reason: string;
}> = [
  {
    category: "deliverables",
    label: "Exact Pages / Deliverables",
    risk: "high",
    question: "How many pages or screens are needed in v1, and what should each page include?",
    reason: "No explicit page count or deliverable list was stated.",
  },
  {
    category: "timeline",
    label: "Target Deadline / Launch Date",
    risk: "high",
    question: "What is your target launch date, and are there any fixed milestone dates?",
    reason: "No calendar deadline or timeframe was confirmed.",
  },
  {
    category: "budget",
    label: "Budget Range / Pricing Model",
    risk: "high",
    question: "What budget range have you allocated for this project (fixed-price or hourly)?",
    reason: "No budget or pricing constraint was mentioned.",
  },
  {
    category: "content",
    label: "Content & Asset Ownership",
    risk: "medium",
    question: "Will you provide the final text copy, logos, and images, or should content creation be included?",
    reason: "Unclear who is responsible for providing copy, media, and brand assets.",
  },
  {
    category: "acceptance",
    label: "Definition of Done / Acceptance Criteria",
    risk: "medium",
    question: "What does 'done' look like for sign-off (e.g., staging approval, deployment, performance targets)?",
    reason: "No acceptance criteria or sign-off conditions were specified.",
  },
];

function summarizeConfirmedByCategory(
  items: RequirementItem[],
  categories: RequirementCategory[]
): string {
  const confirmed = items.filter(
    (i) => i.status === "confirmed" && categories.includes(i.category)
  );
  if (confirmed.length === 0) return TBC;
  return confirmed.map((c) => c.detail).join("; ");
}

function buildStructuredBrief(items: RequirementItem[]): StructuredBrief {
  return {
    projectGoal: summarizeConfirmedByCategory(items, ["deliverables"]),
    targetAudience: TBC, // Rarely stated explicitly in short chat leads; locked to TBC unless confirmed
    deliverablesSummary: summarizeConfirmedByCategory(items, ["deliverables"]),
    coreFeatures: summarizeConfirmedByCategory(items, ["features"]),
    contentOwnership: summarizeConfirmedByCategory(items, ["content"]),
    timelineDeadline: summarizeConfirmedByCategory(items, ["timeline"]),
    budgetConstraints: summarizeConfirmedByCategory(items, ["budget", "constraints"]),
    definitionOfDone: summarizeConfirmedByCategory(items, ["acceptance"]),
  };
}

function buildDeliverablesChecklist(items: RequirementItem[]): DeliverableItem[] {
  const confirmedDeliverables = items.filter(
    (item) =>
      item.status === "confirmed" &&
      item.span?.verified &&
      (item.category === "deliverables" ||
        item.category === "features" ||
        item.category === "constraints")
  );

  return confirmedDeliverables.map((item, idx) => ({
    id: `deliv-${idx + 1}`,
    text: item.detail,
    quote: item.quote ?? item.detail,
    verified: true,
    checked: false,
  }));
}

function buildPrioritizedQuestions(
  items: RequirementItem[],
  vagueFlags: VagueTermFlag[]
): ClientQuestion[] {
  const candidates: ClientQuestion[] = [];
  const seenQuestions = new Set<string>();

  const pushCandidate = (q: Omit<ClientQuestion, "id">) => {
    const norm = q.question.toLowerCase();
    if (seenQuestions.has(norm)) return;
    seenQuestions.add(norm);
    candidates.push({
      ...q,
      id: `q-${candidates.length + 1}`,
    });
  };

  // 1. Questions from Missing & Unclear requirement items
  for (const item of items) {
    if (item.status === "missing" || item.status === "unclear") {
      const template = MISSING_DECISION_TEMPLATES.find(
        (t) => t.category === item.category
      );
      const question =
        item.status === "unclear" && item.quote
          ? `You mentioned "${item.quote}" — ${template?.question ?? `could you clarify the exact scope for ${item.label.toLowerCase()}?`}`
          : template?.question ?? `Could you clarify ${item.label.toLowerCase()}?`;

      pushCandidate({
        question,
        category: item.category,
        risk: item.risk,
        riskScore: RISK_SCORE[item.risk] + (item.status === "missing" ? 5 : 2),
        reason: item.reason ?? `${item.status === "missing" ? "Missing" : "Unclear"} ${item.label.toLowerCase()}`,
      });
    }
  }

  // 2. Questions from Vague Terms (QuARS lexicon)
  for (const flag of vagueFlags) {
    const category: RequirementCategory =
      flag.category.includes("Timeline")
        ? "timeline"
        : flag.category.includes("Budget")
          ? "budget"
          : flag.category.includes("Ownership")
            ? "content"
            : "features";

    pushCandidate({
      question: flag.suggestedQuestion,
      category,
      risk: flag.risk,
      riskScore: RISK_SCORE[flag.risk],
      reason: `Flagged vague term "${flag.term}" (${flag.category})`,
    });
  }

  // Sort by highest riskScore first and cap at 5 questions
  candidates.sort((a, b) => b.riskScore - a.riskScore);
  return candidates.slice(0, 5);
}

/**
 * Live "Scope Freeze" Readiness Meter.
 * Dynamically recalculates readiness as the user edits StructuredBrief fields inline.
 */
export function computeReadinessMetrics(
  brief: StructuredBrief,
  items: RequirementItem[]
): ReadinessMetrics {
  const briefFields = [
    brief.deliverablesSummary,
    brief.coreFeatures,
    brief.contentOwnership,
    brief.timelineDeadline,
    brief.budgetConstraints,
    brief.definitionOfDone,
  ];

  const resolvedFields = briefFields.filter(
    (val) => val.trim() !== "" && val.trim().toLowerCase() !== TBC.toLowerCase()
  ).length;

  const confirmedCount = items.filter((i) => i.status === "confirmed").length;
  const unclearCount = items.filter((i) => i.status === "unclear").length;
  const missingCount = items.filter((i) => i.status === "missing").length;
  const assumedCount = items.filter((i) => i.status === "assumed" && !i.assumedAccepted).length;

  const quotedItems = items.filter((i) => i.status !== "missing" && i.quote);
  const verifiedQuotesCount = quotedItems.filter((i) => i.span?.verified).length;

  const fieldRatio = resolvedFields / briefFields.length;
  const penalty = Math.min(0.35, unclearCount * 0.06 + assumedCount * 0.04);
  const rawScore = Math.round(Math.max(0, Math.min(100, fieldRatio * 100 - penalty * 100 + (confirmedCount > 0 ? 10 : 0))));

  let statusLabel: ReadinessMetrics["statusLabel"] = "Not Ready to Quote";
  if (rawScore >= 75 && unclearCount <= 1 && assumedCount === 0) {
    statusLabel = "Ready to Quote";
  } else if (rawScore >= 40) {
    statusLabel = "Needs Clarification";
  }

  return {
    score: rawScore,
    confirmedCount,
    unclearCount,
    missingCount,
    assumedCount,
    verifiedQuotesCount,
    totalQuotesCount: quotedItems.length,
    statusLabel,
  };
}

/**
 * Main 3-Layer Local Analysis Pipeline.
 * 100% on-device: Layer 1 Deterministic Pre-Scanner -> Layer 2 Structured Extraction
 * -> Layer 3 Verbatim Quote Verifier.
 */
export function analyzeProjectRequest(inputText: string): BriefAnalysis {
  const sanitizedText = inputText.slice(0, MAX_INPUT_CHARS).trim();
  const detectedLanguage = detectClientLanguage(sanitizedText);
  const piiWarnings = detectPiiWarnings(sanitizedText);

  // Layer 1: Deterministic Pre-Scanner
  const { vagueFlags, extractedItems } = runDeterministicScanner(sanitizedText);

  // Layer 2: Convert vague high/medium flags into Unclear items if not already covered,
  // and add Missing items for unstated core categories.
  const combinedItems: RequirementItem[] = [...extractedItems];

  for (const flag of vagueFlags) {
    const alreadyQuoted = combinedItems.some(
      (i) => i.quote?.toLowerCase().includes(flag.term.toLowerCase())
    );
    if (!alreadyQuoted) {
      const category: RequirementCategory =
        flag.category.includes("Timeline")
          ? "timeline"
          : flag.category.includes("Budget")
            ? "budget"
            : flag.category.includes("Ownership")
              ? "content"
              : "features";

      combinedItems.push({
        id: `req-vague-${combinedItems.length + 1}`,
        category,
        label: flag.category,
        detail: `Vague phrase: "${flag.term}"`,
        status: "unclear",
        risk: flag.risk,
        quote: flag.term,
        reason: flag.warning,
      });
    }
  }

  // Check for missing core categories
  for (const template of MISSING_DECISION_TEMPLATES) {
    const hasConfirmed = combinedItems.some(
      (i) => i.category === template.category && i.status === "confirmed"
    );
    if (!hasConfirmed) {
      combinedItems.push({
        id: `req-missing-${combinedItems.length + 1}`,
        category: template.category,
        label: template.label,
        detail: TBC,
        status: "missing",
        risk: template.risk,
        reason: template.reason,
      });
    }
  }

  if (
    detectedLanguage !== "en" &&
    !combinedItems.some((i) => /language|bilingual|hindi|tamil|malayalam/i.test(i.detail))
  ) {
    combinedItems.push({
      id: `req-lang-${combinedItems.length + 1}`,
      category: "constraints",
      label: "Website / App Language",
      detail: TBC,
      status: "missing",
      risk: "medium",
      reason: `Client wrote in ${detectedLanguage.toUpperCase()}—confirm whether the site/app UI should be in English, ${detectedLanguage.toUpperCase()}, or bilingual.`,
    });
  }

  // Layer 3: Verbatim Quote Verifier
  const verifiedItems = verifyRequirementItems(sanitizedText, combinedItems);

  const brief = buildStructuredBrief(verifiedItems);
  const deliverables = buildDeliverablesChecklist(verifiedItems);
  const questions = buildPrioritizedQuestions(verifiedItems, vagueFlags);
  const readiness = computeReadinessMetrics(brief, verifiedItems);

  return {
    id: `brief-${Date.now()}`,
    rawText: sanitizedText,
    analyzedAt: new Date().toISOString(),
    pipelineMode: "deterministic-local",
    detectedLanguage,
    piiWarnings,
    items: verifiedItems,
    vagueFlags,
    brief,
    deliverables,
    questions,
    readiness,
  };
}
