export type RequirementStatus = "confirmed" | "unclear" | "missing" | "assumed";

export type RiskLevel = "high" | "medium" | "low";

export type RequirementCategory =
  | "deliverables"
  | "features"
  | "timeline"
  | "budget"
  | "content"
  | "constraints"
  | "acceptance";

export interface QuoteSpan {
  quote: string;
  start: number;
  end: number;
  verified: boolean;
}

export interface RequirementItem {
  id: string;
  category: RequirementCategory;
  label: string;
  detail: string;
  status: RequirementStatus;
  risk: RiskLevel;
  quote?: string;
  span?: QuoteSpan;
  reason?: string;
  assumedAccepted?: boolean;
}

export interface VagueTermFlag {
  id: string;
  term: string;
  category: string;
  start: number;
  end: number;
  risk: RiskLevel;
  warning: string;
  suggestedQuestion: string;
}

export interface DeliverableItem {
  id: string;
  text: string;
  quote: string;
  verified: boolean;
  checked: boolean;
}

export interface ClientQuestion {
  id: string;
  question: string;
  category: RequirementCategory;
  risk: RiskLevel;
  riskScore: number;
  reason: string;
}

export interface StructuredBrief {
  projectGoal: string;
  targetAudience: string;
  deliverablesSummary: string;
  coreFeatures: string;
  contentOwnership: string;
  timelineDeadline: string;
  budgetConstraints: string;
  definitionOfDone: string;
}

export interface ReadinessMetrics {
  score: number; // 0-100
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  assumedCount?: number;
  verifiedQuotesCount: number;
  totalQuotesCount: number;
  statusLabel: "Not Ready to Quote" | "Needs Clarification" | "Ready to Quote";
}

export interface BriefAnalysis {
  id: string;
  rawText: string;
  analyzedAt: string;
  pipelineMode: "deterministic-local" | "webgpu-local-verified";
  detectedLanguage?: "en" | "hi" | "hinglish" | "ml" | "ta";
  piiWarnings?: string[];
  items: RequirementItem[];
  vagueFlags: VagueTermFlag[];
  brief: StructuredBrief;
  deliverables: DeliverableItem[];
  questions: ClientQuestion[];
  readiness: ReadinessMetrics;
}

export type ReplyTone = "casual" | "professional" | "executive" | "custom";

export type ExportTarget = "markdown" | "notion" | "jira" | "trello";
