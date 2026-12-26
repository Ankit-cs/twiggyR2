import { BriefAnalysis, StructuredBrief } from "@/types/briefready";

export type VersionCause = "review" | "reply" | "edit" | "restore";

export interface BriefVersion {
  id: string;
  number: number;
  at: number;
  cause: VersionCause;
  note: string;
  analysis: BriefAnalysis;
  changes: string[];
}

export interface CompareRow {
  field: keyof StructuredBrief;
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

export const MAX_BRIEF_VERSIONS = 20;

export const CAUSE_LABEL: Record<VersionCause, string> = {
  review: "Request reviewed",
  reply: "Client reply merged",
  edit: "Inline edits",
  restore: "Restored version",
};

const BRIEF_FIELDS: Array<{ field: keyof StructuredBrief; label: string }> = [
  { field: "projectGoal", label: "Project Goal" },
  { field: "targetAudience", label: "Target Audience" },
  { field: "deliverablesSummary", label: "Deliverables & Pages" },
  { field: "coreFeatures", label: "Core Features" },
  { field: "contentOwnership", label: "Content Ownership" },
  { field: "timelineDeadline", label: "Timeline & Deadline" },
  { field: "budgetConstraints", label: "Budget & Constraints" },
  { field: "definitionOfDone", label: "Definition of Done" },
];

export function compareBriefVersions(
  before: BriefAnalysis,
  after: BriefAnalysis
): CompareRow[] {
  return BRIEF_FIELDS.map(({ field, label }) => {
    const a = before.brief[field];
    const b = after.brief[field];
    return {
      field,
      label,
      before: a,
      after: b,
      changed: a !== b,
    };
  });
}

export function createBriefVersion(
  existing: BriefVersion[],
  analysis: BriefAnalysis,
  cause: VersionCause,
  note = ""
): BriefVersion[] {
  const prev = existing[0];
  const changes = prev
    ? compareBriefVersions(prev.analysis, analysis)
        .filter((r) => r.changed)
        .map((r) => `${r.label}: ${r.before} → ${r.after}`)
    : ["Initial brief snapshot"];

  const nextVersion: BriefVersion = {
    id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    number: (prev?.number ?? 0) + 1,
    at: Date.now(),
    cause,
    note,
    analysis,
    changes: changes.length > 0 ? changes : ["Updated items / readiness"],
  };

  return [nextVersion, ...existing].slice(0, MAX_BRIEF_VERSIONS);
}
