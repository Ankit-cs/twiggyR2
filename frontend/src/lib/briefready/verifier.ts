import { QuoteSpan, RequirementItem } from "@/types/briefready";

function buildNormalizedIndexMap(rawText: string): {
  normText: string;
  map: number[];
} {
  let normText = "";
  const map: number[] = [];
  let prevWasSpace = false;

  for (let i = 0; i < rawText.length; i++) {
    let ch = rawText[i];
    if (ch === "“" || ch === "”") ch = '"';
    else if (ch === "‘" || ch === "’") ch = "'";
    else if (ch === "—" || ch === "–") ch = "-";

    const isSpace = /\s/.test(ch);
    if (isSpace) {
      if (!prevWasSpace && normText.length > 0) {
        normText += " ";
        map.push(i);
      }
      prevWasSpace = true;
      continue;
    }

    prevWasSpace = false;
    normText += ch.toLowerCase();
    map.push(i);
  }

  return { normText, map };
}

/**
 * Layer 3: Verbatim Quote Verifier.
 * Performs deterministic character-index substring matching (including normalized
 * whitespace/quotes and ellipsis `...` segment checks) against `rawText`.
 * Any ungrounded claim is quarantined to "unclear" with `verified: false`
 * and barred from the Confirmed Deliverables Checklist.
 */
export function findVerbatimSpan(rawText: string, quote?: string): QuoteSpan | undefined {
  if (!quote || !quote.trim()) return undefined;
  const trimmed = quote.trim();

  const exactIdx = rawText.indexOf(trimmed);
  if (exactIdx !== -1) {
    return {
      quote: rawText.slice(exactIdx, exactIdx + trimmed.length),
      start: exactIdx,
      end: exactIdx + trimmed.length,
      verified: true,
    };
  }

  const lowerIdx = rawText.toLowerCase().indexOf(trimmed.toLowerCase());
  if (lowerIdx !== -1) {
    return {
      quote: rawText.slice(lowerIdx, lowerIdx + trimmed.length),
      start: lowerIdx,
      end: lowerIdx + trimmed.length,
      verified: true,
    };
  }

  // Normalized & ellipsis-aware fallback
  const { normText, map } = buildNormalizedIndexMap(rawText);
  const segments = trimmed
    .split(/\.\.\.|…/)
    .map((s) =>
      s
        .toLowerCase()
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[—–]/g, "-")
        .replace(/\s+/g, " ")
        .replace(/^[,;:\s]+|[,;:\s]+$/g, "")
    )
    .filter(Boolean);

  if (segments.length > 0) {
    let cursor = 0;
    let firstStart = -1;
    let lastEnd = -1;
    let allMatched = true;

    for (const seg of segments) {
      const idx = normText.indexOf(seg, cursor);
      if (idx === -1) {
        allMatched = false;
        break;
      }
      if (firstStart === -1) firstStart = idx;
      lastEnd = idx + seg.length - 1;
      cursor = idx + seg.length;
    }

    if (allMatched && firstStart !== -1 && lastEnd >= firstStart && lastEnd < map.length) {
      const origStart = map[firstStart];
      const origEnd = map[lastEnd] + 1;
      return {
        quote: rawText.slice(origStart, origEnd),
        start: origStart,
        end: origEnd,
        verified: true,
      };
    }
  }

  return {
    quote: trimmed,
    start: -1,
    end: -1,
    verified: false,
  };
}

export function verifyRequirementItems(
  rawText: string,
  items: RequirementItem[]
): RequirementItem[] {
  return items.map((item) => {
    if (item.status === "missing") {
      return item;
    }

    const span = findVerbatimSpan(rawText, item.quote);
    if (!span || !span.verified) {
      return {
        ...item,
        status: "unclear",
        span,
        reason:
          item.reason ??
          "Quarantined by Verbatim Quote Verifier: phrase could not be matched to the original request.",
      };
    }

    return {
      ...item,
      quote: span.quote,
      span,
    };
  });
}

export function countQuarantinedItems(items: RequirementItem[]): number {
  return items.filter(
    (item) => item.status === "unclear" && item.span && item.span.verified === false
  ).length;
}
