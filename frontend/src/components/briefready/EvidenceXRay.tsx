"use client";

import { useMemo } from "react";
import { RequirementCategory, RequirementItem, VagueTermFlag } from "@/types/briefready";

interface HighlightSegment {
  text: string;
  start: number;
  end: number;
  kind: "plain" | "confirmed" | "unclear";
  category?: RequirementCategory;
  itemId?: string;
  allAnchorIds?: string[];
  tooltip?: string;
}

interface RawSpan {
  start: number;
  end: number;
  kind: "confirmed" | "unclear";
  category: RequirementCategory;
  itemId: string;
  tooltip: string;
}

interface EvidenceXRayProps {
  rawText: string;
  items: RequirementItem[];
  vagueFlags: VagueTermFlag[];
  activeItemId: string | null;
  colorByCategory?: boolean;
  onSelectItem: (itemId: string) => void;
  onHoverItem?: (itemId: string | null) => void;
}

function buildShortestSpanSegments(
  rawText: string,
  items: RequirementItem[],
  vagueFlags: VagueTermFlag[]
): HighlightSegment[] {
  const spans: RawSpan[] = [];

  for (const item of items) {
    if (
      item.span &&
      item.span.verified &&
      item.span.start >= 0 &&
      item.span.end > item.span.start &&
      (item.status === "confirmed" || item.status === "unclear")
    ) {
      spans.push({
        start: item.span.start,
        end: item.span.end,
        kind: item.status,
        category: item.category,
        itemId: item.id,
        tooltip: `${item.label}: ${item.reason ?? "Verified verbatim quote"}`,
      });
    }
  }

  for (const flag of vagueFlags) {
    const matchingItem = items.find(
      (i) =>
        i.status === "unclear" &&
        i.quote?.toLowerCase() === flag.term.toLowerCase()
    );
    spans.push({
      start: flag.start,
      end: flag.end,
      kind: "unclear",
      category: matchingItem?.category ?? "features",
      itemId: matchingItem?.id ?? flag.id,
      tooltip: `${flag.category}: ${flag.warning}`,
    });
  }

  if (spans.length === 0) {
    return [
      {
        text: rawText,
        start: 0,
        end: rawText.length,
        kind: "plain",
      },
    ];
  }

  // Shortest-span-first priority: inner budgets, dates, and ambiguities win over outer prose
  const sorted = [...spans].sort(
    (a, b) =>
      a.end - a.start - (b.end - b.start) ||
      (a.kind === "unclear" && b.kind !== "unclear" ? -1 : 0) ||
      a.start - b.start
  );

  const boundaries = new Set<number>([0, rawText.length]);
  for (const sp of sorted) {
    boundaries.add(Math.max(0, Math.min(rawText.length, sp.start)));
    boundaries.add(Math.max(0, Math.min(rawText.length, sp.end)));
  }

  const points = Array.from(boundaries).sort((a, b) => a - b);
  const segments: HighlightSegment[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;

    const covering = sorted.filter((sp) => sp.start <= start && sp.end >= end);
    if (covering.length === 0) {
      segments.push({
        text: rawText.slice(start, end),
        start,
        end,
        kind: "plain",
      });
      continue;
    }

    const primary = covering[0];
    const allAnchorIds = Array.from(new Set(covering.map((c) => c.itemId)));
    const combinedTooltip = Array.from(new Set(covering.map((c) => c.tooltip))).join(" | ");

    segments.push({
      text: rawText.slice(start, end),
      start,
      end,
      kind: primary.kind,
      category: primary.category,
      itemId: primary.itemId,
      allAnchorIds,
      tooltip: combinedTooltip,
    });
  }

  return segments;
}

function getHighlightStyle(
  kind: "confirmed" | "unclear",
  category: RequirementCategory | undefined,
  colorByCategory: boolean
): string {
  if (kind === "unclear") {
    return "bg-[#F59E0B]/20 text-[#FDE68A] border-b-2 border-[#F59E0B] hover:bg-[#F59E0B]/30";
  }
  if (!colorByCategory) {
    return "bg-[#22C55E]/20 text-[#86EFAC] border-b-2 border-[#22C55E] hover:bg-[#22C55E]/30";
  }
  switch (category) {
    case "timeline":
      return "bg-[#10B981]/20 text-[#6EE7B7] border-b-2 border-[#10B981] hover:bg-[#10B981]/30";
    case "budget":
      return "bg-[#F43F5E]/20 text-[#FDA4AF] border-b-2 border-[#F43F5E] hover:bg-[#F43F5E]/30";
    case "deliverables":
    case "features":
      return "bg-[#06B6D4]/20 text-[#67E8F9] border-b-2 border-[#06B6D4] hover:bg-[#06B6D4]/30";
    case "constraints":
    case "content":
    case "acceptance":
      return "bg-[#A855F7]/20 text-[#D8B4FE] border-b-2 border-[#A855F7] hover:bg-[#A855F7]/30";
    default:
      return "bg-[#22C55E]/20 text-[#86EFAC] border-b-2 border-[#22C55E] hover:bg-[#22C55E]/30";
  }
}

export function EvidenceXRay({
  rawText,
  items,
  vagueFlags,
  activeItemId,
  colorByCategory = true,
  onSelectItem,
  onHoverItem,
}: EvidenceXRayProps) {
  const segments = useMemo(
    () => buildShortestSpanSegments(rawText, items, vagueFlags),
    [rawText, items, vagueFlags]
  );

  return (
    <div className="rounded-lg border border-[#D8CBB3]/14 bg-[#161614] p-4 text-sm leading-7 text-[#EFE7D8] whitespace-pre-wrap font-sans">
      {segments.map((seg, idx) => {
        if (seg.kind === "plain") {
          return <span key={idx}>{seg.text}</span>;
        }

        const isSelected =
          activeItemId !== null &&
          (seg.itemId === activeItemId ||
            (seg.allAnchorIds?.includes(activeItemId) ?? false));

        const baseClasses = getHighlightStyle(
          seg.kind,
          seg.category,
          colorByCategory
        );

        return (
          <button
            key={idx}
            type="button"
            data-item-id={seg.itemId}
            data-anchor-ids={seg.allAnchorIds?.join(",")}
            title={seg.tooltip}
            onClick={() => seg.itemId && onSelectItem(seg.itemId)}
            onMouseEnter={() => seg.itemId && onHoverItem?.(seg.itemId)}
            onMouseLeave={() => onHoverItem?.(null)}
            className={`inline rounded px-1 py-0.5 text-left transition-all cursor-pointer ${baseClasses} ${
              isSelected ? "ring-2 ring-[#2F6BFF] font-semibold" : ""
            }`}
          >
            {seg.text}
          </button>
        );
      })}
    </div>
  );
}
