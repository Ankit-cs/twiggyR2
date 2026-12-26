import { RequirementCategory, RequirementItem } from "@/types/briefready";
import { toAsciiDigits } from "./language";

export interface ReplyClause {
  quote: string;
  label?: RequirementCategory;
  number?: number;
  isUndecided: boolean;
}

const LABEL_MAP: Array<[RegExp, RequirementCategory]> = [
  [/^(deadline|timeline|timeframe|delivery date|due date|launch|when)$/i, "timeline"],
  [/^(budget|cost|price|pricing|fee|fees)$/i, "budget"],
  [/^(pages?|screens?|sections?|deliverables?|scope)$/i, "deliverables"],
  [/^(features?|functionality|integrations?|payments?)$/i, "features"],
  [/^(content|copy|text|photos?|images?|design|assets?)$/i, "content"],
  [/^(constraints?|platform|domain|hosting)$/i, "constraints"],
  [/^(definition of done|done|acceptance|sign[- ]?off)$/i, "acceptance"],
];

const UNDECIDED_RX =
  /\b(?:haven['’]?t|have not|hasn['’]?t|not yet)\s+(?:decided|confirmed|chosen|finalized|finalised)\b|\bundecided\b|\bnot sure\b|\btbd\b|\bto be decided\b|\bpata nahi\b|\babhi decide nahi\b|\bbaad mein batayenge\b|पता नहीं|तय नहीं|തീരുമാനിച്ചിട്ടില്ല|முடிவு செய்யவில்லை/i;

const NUMBERED_LINE_RX = /^\s*([0-9०-९൦-൯௦-௯]{1,2})[.)]\s+(.+)$/;
const BULLET_LINE_RX = /^\s*[-*•]\s+\S/;
const LABELLED_LINE_RX = /^\s*([A-Za-z][A-Za-z\s/&]{1,28})\s*:\s*(.+)$/;

/**
 * Splits a client's follow-up reply into structured clauses:
 * 1. Numbered answers ("1. May 20" or "3. Pages:\n- Home\n- Menu")
 * 2. Labelled lines ("Budget: $4,500")
 * 3. Plain sentences, while flagging undecided/deferred answers.
 */
export function parseClientReply(replyText: string): ReplyClause[] {
  const lines = replyText.split(/\r?\n/);
  const clauses: ReplyClause[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    const numMatch = rawLine.match(NUMBERED_LINE_RX);
    if (numMatch) {
      const num = parseInt(toAsciiDigits(numMatch[1]), 10);
      let body = numMatch[2].trim();

      // Collect indented/subsequent bullet lines belonging to this numbered answer
      while (i + 1 < lines.length && BULLET_LINE_RX.test(lines[i + 1])) {
        i++;
        body += `, ${lines[i].trim().replace(/^[-*•]\s+/, "")}`;
      }

      clauses.push({
        quote: body,
        number: Number.isFinite(num) ? num : undefined,
        isUndecided: UNDECIDED_RX.test(body),
      });
      continue;
    }

    const labelMatch = rawLine.match(LABELLED_LINE_RX);
    if (labelMatch) {
      const key = labelMatch[1].trim();
      const body = labelMatch[2].trim();
      const matchedCat = LABEL_MAP.find(([rx]) => rx.test(key))?.[1];
      if (matchedCat) {
        clauses.push({
          quote: body,
          label: matchedCat,
          isUndecided: UNDECIDED_RX.test(body),
        });
        continue;
      }
    }

    clauses.push({
      quote: rawLine,
      isUndecided: UNDECIDED_RX.test(rawLine),
    });
  }

  return clauses;
}

export function mapReplyClausesToItems(
  clauses: ReplyClause[],
  questions: Array<{ category: RequirementCategory; question: string }>,
  existingItems: RequirementItem[]
): RequirementItem[] {
  const next = [...existingItems];

  for (const clause of clauses) {
    let targetCategory: RequirementCategory | undefined = clause.label;
    if (!targetCategory && clause.number && questions[clause.number - 1]) {
      targetCategory = questions[clause.number - 1].category;
    }
    if (!targetCategory) continue;

    const existingIdx = next.findIndex(
      (it) => it.category === targetCategory && it.status !== "confirmed"
    );

    if (existingIdx !== -1) {
      next[existingIdx] = {
        ...next[existingIdx],
        detail: clause.quote,
        quote: clause.quote,
        status: clause.isUndecided ? "unclear" : "confirmed",
        reason: clause.isUndecided
          ? "Client indicated this is still undecided."
          : "Confirmed via client follow-up reply.",
      };
    } else {
      next.push({
        id: `req-reply-${next.length + 1}`,
        category: targetCategory,
        label: `Client Reply (${targetCategory})`,
        detail: clause.quote,
        quote: clause.quote,
        status: clause.isUndecided ? "unclear" : "confirmed",
        risk: clause.isUndecided ? "high" : "low",
        reason: clause.isUndecided
          ? "Client indicated this is still undecided."
          : "Confirmed via client follow-up reply.",
      });
    }
  }

  return next;
}
