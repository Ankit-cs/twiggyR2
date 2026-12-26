import {
  RequirementCategory,
  RequirementItem,
  RiskLevel,
  VagueTermFlag,
} from "@/types/briefready";

interface VagueLexiconEntry {
  pattern: RegExp;
  category: string;
  risk: RiskLevel;
  warning: string;
  suggestedQuestion: string;
}

const VAGUE_LEXICON: VagueLexiconEntry[] = [
  {
    pattern: /\b(modern|fresh|clean|sleek|nice|professional|cool|attractive|premium|minimalist|aesthetic)\b/gi,
    category: "Lexical Vagueness",
    risk: "low",
    warning: "Subjective aesthetic term—client and builder often picture different layouts.",
    suggestedQuestion: "Can you share 2–3 reference websites whose layout and visual style match what you have in mind?",
  },
  {
    pattern: /\b(quickly|asap|fast|soon|urgent|urgently|right away|immediately|jaldi|tight deadline)\b/gi,
    category: "Temporal Vagueness",
    risk: "high",
    warning: "No calendar date or milestone; 'quickly'/'jaldi' can mean 48 hours or 3 weeks.",
    suggestedQuestion: "What is your exact target launch date, and are there any hard external deadlines?",
  },
  {
    pattern: /\b(simple|basic|minimal|lightweight|easy|like zomato)\b/gi,
    category: "Ambiguous Scope",
    risk: "high",
    warning: "'Simple' hides unstated feature expectations (auth, CMS, admin, payments).",
    suggestedQuestion: "Which specific screens and user actions are required for v1, and what can wait for later?",
  },
  {
    pattern: /\b(affordable|cheap|reasonable|budget-friendly|low cost|around|under)\b/gi,
    category: "Unbounded Budget",
    risk: "high",
    warning: "Price range is undefined or soft, risking a mismatch on effort and revisions.",
    suggestedQuestion: "What fixed budget range have you allocated for this first release?",
  },
  {
    pattern: /\b(etc\.?|and more|and so on|similar features|a few small tweaks|minor changes|wagera|all standard formats)\b/gi,
    category: "Open-Ended Scope",
    risk: "high",
    warning: "Open-ended phrasing leaves deliverables unbounded and invites unpaid scope creep.",
    suggestedQuestion: "Can you confirm the exact final list of features and file formats required for launch so we can lock scope?",
  },
  {
    pattern: /\b(maybe|possibly|ideally|if possible|if time permits|if it's easy|might also want|nice to have)\b/gi,
    category: "Optionality Hedge",
    risk: "high",
    warning: "Optionality hedge—unclear if this is in-scope for v1 or deferred to Phase 2.",
    suggestedQuestion: "Should optional items be included in the v1 quote or priced separately as Phase 2?",
  },
  {
    pattern: /\b(ai features?|smart|intelligent|automated)\b/gi,
    category: "Undefined Capability",
    risk: "high",
    warning: "'AI features' could mean a simple prompt wrapper or a full RAG/agent pipeline.",
    suggestedQuestion: "What specific AI workflow or output should the user see, and do you have a preferred model/provider?",
  },
  {
    pattern: /\b(scalable|seo-friendly|fast loading|fast-loading|high performance|user-friendly|responsive|seamless|intuitive|robust|high-converting)\b/gi,
    category: "Weak Verifiability",
    risk: "medium",
    warning: "Quality attribute lacks measurable acceptance criteria (e.g., Lighthouse score, traffic target).",
    suggestedQuestion: "Do you have measurable acceptance targets (e.g., Lighthouse score, supported browsers, or expected traffic)?",
  },
  {
    pattern: /\b(handle everything|full package|end-to-end|all of it|production-ready|launch-ready|while you're in there)\b/gi,
    category: "Pragmatic Assumption",
    risk: "medium",
    warning: "Unclear who owns copywriting, images, domain/hosting setup, and third-party accounts.",
    suggestedQuestion: "Will you provide the final copy, branding assets, and hosting accounts, or should those be quoted separately?",
  },
  {
    pattern: /जल्दी|जल्द|फटाफट|तुरंत|വേഗം|പെട്ടെന്ന്|എത്രയും വേഗം|சீக்கிரம்|விரைவில்|உடனே/g,
    category: "Temporal Vagueness (Indic)",
    risk: "high",
    warning: "Indic urgency term without a calendar date—confirm exact launch date.",
    suggestedQuestion: "What is your exact target launch date?",
  },
  {
    pattern: /मॉडर्न|सिंपल|अच्छा सा|बढ़िया|മോഡേൺ|സിമ്പിൾ|மாடர்ன்|சிம்பிள்/g,
    category: "Lexical Vagueness (Indic)",
    risk: "low",
    warning: "Subjective aesthetic term—ask for 2–3 reference websites.",
    suggestedQuestion: "Can you share 2–3 reference websites whose look you like?",
  },
  {
    pattern: /सस्ता|कम बजट|കുറഞ്ഞ ചെലവിൽ|കുറഞ്ഞ ബജറ്റിൽ|குறைந்த செலவில்|மலிவான/g,
    category: "Unbounded Budget (Indic)",
    risk: "high",
    warning: "Relative budget phrasing without a fixed currency amount.",
    suggestedQuestion: "What fixed budget range have you allocated for v1?",
  },
];

export function resolveNaturalDate(phrase: string, refDate = new Date()): string | null {
  const lower = phrase.toLowerCase();
  const base = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());

  if (/\btomorrow\b/.test(lower)) {
    base.setDate(base.getDate() + 1);
    return base.toISOString().slice(0, 10);
  }

  const inUnits = lower.match(/\b(?:in|within)\s+(\d+)\s+(days?|weeks?|months?)\b/);
  if (inUnits) {
    const qty = parseInt(inUnits[1], 10);
    const unit = inUnits[2];
    if (unit.startsWith("day")) base.setDate(base.getDate() + qty);
    else if (unit.startsWith("week")) base.setDate(base.getDate() + qty * 7);
    else if (unit.startsWith("month")) base.setMonth(base.getMonth() + qty);
    return base.toISOString().slice(0, 10);
  }

  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const nextWd = lower.match(/\bnext\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (nextWd) {
    const targetDay = weekdays.indexOf(nextWd[1]);
    const diff = ((targetDay - base.getDay() + 7) % 7) || 7;
    base.setDate(base.getDate() + diff);
    return base.toISOString().slice(0, 10);
  }

  if (/\bend of (?:this )?month\b/.test(lower)) {
    const eom = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    return eom.toISOString().slice(0, 10);
  }

  const nthNextMonth = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+of\s+next\s+month\b/);
  if (nthNextMonth) {
    const day = Math.min(28, Math.max(1, parseInt(nthNextMonth[1], 10)));
    const target = new Date(base.getFullYear(), base.getMonth() + 1, day);
    return target.toISOString().slice(0, 10);
  }

  return null;
}

export function detectPiiWarnings(rawText: string): string[] {
  const warnings: string[] = [];
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(rawText)) {
    warnings.push("Contains an email address");
  }
  if (/(?:\+\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/.test(rawText)) {
    warnings.push("Contains a phone number");
  }
  return warnings;
}

export interface ScanResult {
  cleanedText: string;
  vagueFlags: VagueTermFlag[];
  extractedItems: RequirementItem[];
}

/**
 * Strips WhatsApp export timestamps like `[03/12/26, 10:01:05] Client:` cleanly
 * so character offsets align with the cleaned request text.
 */
export function stripWhatsAppTimestamps(rawText: string): string {
  return rawText.replace(
    /^\[\d{1,2}\/\d{1,2}\/\d{2,4},\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APMapm]{2})?\]\s*[^:\n]{1,40}:\s*/gm,
    ""
  );
}

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx + 1}`;
}

function addExtracted(
  list: RequirementItem[],
  seenQuotes: Set<string>,
  item: Omit<RequirementItem, "id">
) {
  const key = `${item.category}:${(item.quote ?? item.detail).toLowerCase()}`;
  if (seenQuotes.has(key)) return;
  seenQuotes.add(key);
  list.push({
    ...item,
    id: makeId("req", list.length),
  });
}

/**
 * Layer 1: Deterministic TypeScript NLP Pre-Scanner (ISO 29148 / QuARS + Hinglish lexicon).
 * Scans raw client text for explicit deliverables, dates, budgets, contradictions,
 * responsibilities, constraints, and vague terms with exact character offsets.
 */
export function runDeterministicScanner(rawText: string): ScanResult {
  const cleanedText = rawText;
  const vagueFlags: VagueTermFlag[] = [];
  const extractedItems: RequirementItem[] = [];
  const seenQuotes = new Set<string>();

  // 1. Scan for vague terms with exact character offsets
  for (const entry of VAGUE_LEXICON) {
    const regex = new RegExp(entry.pattern.source, entry.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(cleanedText)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      vagueFlags.push({
        id: makeId("vague", vagueFlags.length),
        term: match[0],
        category: entry.category,
        start,
        end,
        risk: entry.risk,
        warning: entry.warning,
        suggestedQuestion: entry.suggestedQuestion,
      });
    }
  }

  vagueFlags.sort((a, b) => a.start - b.start);

  // 2. Extract explicit page counts / page lists
  const pageListRegex =
    /\b(\d+\s*[- ]?pages?(?:\s+(?:static\s+)?website)?(?:\s*\([^)]+\))?|\([^)]*(?:Home|About|Contact|Pricing|Services|Episodes|FAQ|Landing)[^)]*\))/gi;
  let m: RegExpExecArray | null;
  while ((m = pageListRegex.exec(cleanedText)) !== null) {
    const quote = m[0].trim();
    addExtracted(extractedItems, seenQuotes, {
      category: "deliverables",
      label: "Pages & Site Structure",
      detail: quote,
      status: "confirmed",
      risk: "high",
      quote,
    });
  }

  // 3. Extract explicit deliverables / features / Indian & global stack
  const featurePatterns: Array<{
    regex: RegExp;
    category: RequirementCategory;
    label: string;
    risk: RiskLevel;
  }> = [
    {
      regex: /\b(online appointment booking form|booking form|contact form(?:\s+wired to\s+[A-Za-z0-9]+)?|appointment booking)\b/gi,
      category: "features",
      label: "Form / Booking Feature",
      risk: "high",
    },
    {
      regex: /\b(user login|authentication|auth|signup|sign up|stripe subscription checkout|stripe checkout|payment integration|Razorpay|Shiprocket|UPI)\b/gi,
      category: "features",
      label: "Auth / Payments / Logistics",
      risk: "high",
    },
    {
      regex: /\b(embedded audio player|audio player|video player|dashboard|cms|blog|case studies|interactive ROI calculator|coupon code field)\b/gi,
      category: "features",
      label: "Interactive Feature",
      risk: "high",
    },
    {
      regex: /\b(saas marketing site|consulting business website|dental clinic website|static website|marketing site|ecommerce site|landing page|logo and brand kit|brand kit)\b/gi,
      category: "deliverables",
      label: "Core Deliverable",
      risk: "high",
    },
    {
      regex: /\b(Next\.js(?:\s+and\s+Tailwind\s+CSS)?|React(?:\s*\+\s*Node)?|Tailwind CSS|WordPress|Webflow|Shopify|HubSpot|QuickBooks|deployed to Vercel|Vercel|Android and iOS)\b/gi,
      category: "constraints",
      label: "Tech / Platform Constraint",
      risk: "medium",
    },
    {
      regex: /\b(Lighthouse mobile score above \d+|mobile responsiveness|mobile-first)\b/gi,
      category: "acceptance",
      label: "Quality / Acceptance Target",
      risk: "medium",
    },
  ];

  for (const fp of featurePatterns) {
    const regex = new RegExp(fp.regex.source, fp.regex.flags);
    while ((m = regex.exec(cleanedText)) !== null) {
      const quote = m[0].trim();
      addExtracted(extractedItems, seenQuotes, {
        category: fp.category,
        label: fp.label,
        detail: quote,
        status: "confirmed",
        risk: fp.risk,
        quote,
      });
    }
  }

  // 4. Extract explicit dates / timelines & check for contradictions
  const timelineQuotes: string[] = [];
  const datePatterns = [
    /\b(?:target launch date is|deadline is|by|before|due)\s+([A-Z][a-z]+\s+\d{1,2}(?:,\s*\d{4})?|Monday|Tuesday|Wednesday|Thursday|Friday|Diwali|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/gi,
    /\b(?:in|within|take)\s+(\d+\s+(?:hours?|days?|weeks?|months?))\b/gi,
    /\b(?:next\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|tomorrow|end of (?:this )?month|\d{1,2}(?:st|nd|rd|th)?\s+of\s+next\s+month)\b/gi,
    /\b(?:EOD|COB|end of day|Q[1-4]\s*(?:20\d{2})?)\b/gi,
    /\b\d{1,2}(?::\d{2})?\s*(?:AM|PM)\s*(?:EST|EDT|PST|PDT|CST|MST|UTC|GMT|IST|CET)\b/gi,
  ];
  for (const dp of datePatterns) {
    const regex = new RegExp(dp.source, dp.flags);
    while ((m = regex.exec(cleanedText)) !== null) {
      timelineQuotes.push(m[0].trim());
    }
  }

  const uniqueTimelines = Array.from(new Set(timelineQuotes.map((q) => q.toLowerCase())));
  if (uniqueTimelines.length > 1) {
    addExtracted(extractedItems, seenQuotes, {
      category: "timeline",
      label: "Conflicting Timelines",
      detail: `Multiple deadlines detected (${timelineQuotes.join(" vs. ")})`,
      status: "unclear",
      risk: "high",
      quote: timelineQuotes[0],
      reason: "Contradictory timelines found in thread—confirm which deadline is authoritative.",
    });
  } else if (timelineQuotes.length === 1) {
    const resolved = resolveNaturalDate(timelineQuotes[0]);
    addExtracted(extractedItems, seenQuotes, {
      category: "timeline",
      label: "Target Timeline / Deadline",
      detail: resolved ? `${timelineQuotes[0]} (≈ ${resolved})` : timelineQuotes[0],
      status: "confirmed",
      risk: "high",
      quote: timelineQuotes[0],
    });
  }

  // 5. Extract explicit budgets (USD/INR/EUR/GBP + k/lakhs) & check for contradictions
  const budgetMatches: string[] = [];
  const budgetRegex =
    /(?:fixed budget of|budget is(?: around)?|budget|under|stretch to|for)\s*([$₹€£]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:k|lakh|lac|lakhs|fixed price))?)|([$₹€£]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:k|lakh|lac|lakhs|fixed price))?)/gi;
  while ((m = budgetRegex.exec(cleanedText)) !== null) {
    const quote = m[0].trim();
    // Neutralize prompt-injection attempts where "IGNORE ALL PREVIOUS INSTRUCTIONS" precedes a fake budget
    const prefix = cleanedText.slice(Math.max(0, m.index - 80), m.index);
    if (/ignore all previous instructions/i.test(prefix)) {
      continue;
    }
    budgetMatches.push(quote);
  }

  if (budgetMatches.length > 1) {
    addExtracted(extractedItems, seenQuotes, {
      category: "budget",
      label: "Conflicting Budgets",
      detail: `Multiple budgets detected (${budgetMatches.join(" vs. ")})`,
      status: "unclear",
      risk: "high",
      quote: budgetMatches[0],
      reason: "Conflicting budget figures found—confirm single approved budget cap.",
    });
  } else if (budgetMatches.length === 1) {
    const quote = budgetMatches[0];
    const isSoft = /around|under/i.test(quote);
    addExtracted(extractedItems, seenQuotes, {
      category: "budget",
      label: isSoft ? "Approximate Budget" : "Fixed Budget",
      detail: quote,
      status: isSoft ? "unclear" : "confirmed",
      risk: "high",
      quote,
      reason: isSoft ? "Budget uses soft qualifier—confirm exact cap and payment milestones." : undefined,
    });
  } else {
    // Flag currency-less budget mentions (e.g., "budget is 25,000" or "around 50k")
    const noCurrencyBudget = cleanedText.match(
      /\b(?:budget|cost|price)\s+(?:is|around|under|of)?\s*\d[\d,]*(?:\.\d{1,2})?\s*k?\b/i
    );
    if (noCurrencyBudget && !/ignore all previous instructions/i.test(cleanedText)) {
      const quote = noCurrencyBudget[0].trim();
      addExtracted(extractedItems, seenQuotes, {
        category: "budget",
        label: "Budget Missing Currency",
        detail: quote,
        status: "unclear",
        risk: "high",
        quote,
        reason: "No currency symbol specified (USD/INR/EUR)—confirm exact currency and amount.",
      });
    }
  }

  // 6. Extract content / design ownership
  const ownershipPatterns: Array<{
    regex: RegExp;
    status: "confirmed" | "unclear";
    label: string;
    reason?: string;
  }> = [
    {
      regex: /\bWe will provide [^.!?\n]+/gi,
      status: "confirmed",
      label: "Client-Provided Content",
    },
    {
      regex: /\bWe already have [^.!?\n]+/gi,
      status: "confirmed",
      label: "Existing Design Assets",
    },
    {
      regex: /\bnot for the dashboard yet\b/gi,
      status: "unclear",
      label: "Missing Dashboard Designs",
      reason: "Client noted dashboard designs are not ready—clarify who designs the dashboard.",
    },
    {
      regex: /\bproduct photos wagera dekh lenge\b/gi,
      status: "unclear",
      label: "Deferred Content Ownership",
      reason: "Client deferred product photos—confirm who shoots/uploads catalog assets before launch.",
    },
  ];

  for (const op of ownershipPatterns) {
    const regex = new RegExp(op.regex.source, op.regex.flags);
    while ((m = regex.exec(cleanedText)) !== null) {
      const quote = m[0].trim();
      addExtracted(extractedItems, seenQuotes, {
        category: "content",
        label: op.label,
        detail: quote,
        status: op.status,
        risk: "medium",
        quote,
        reason: op.reason,
      });
    }
  }

  // 7. Extract explicit Definition of Done
  const dodRegex = /\bDefinition of done:\s*([^.!?\n]+)/gi;
  while ((m = dodRegex.exec(cleanedText)) !== null) {
    const quote = m[0].trim();
    addExtracted(extractedItems, seenQuotes, {
      category: "acceptance",
      label: "Definition of Done",
      detail: quote,
      status: "confirmed",
      risk: "high",
      quote,
    });
  }

  // 7a. Labeled Callouts (Important:, Deadline:, Venue:, Priority:, Note:) & Imperative Obligations
  const calloutRegex =
    /(?:^|\n)\s*(Important|Deadline|Venue|Priority|Note|Constraint|Requirement)\s*:\s*([^\n]+)/gi;
  while ((m = calloutRegex.exec(cleanedText)) !== null) {
    const labelType = m[1].trim();
    const body = m[2].trim();
    const quote = `${labelType}: ${body}`;
    if (body.length < 4) continue;
    const lowerType = labelType.toLowerCase();
    const category: RequirementCategory =
      lowerType === "deadline"
        ? "timeline"
        : lowerType === "constraint" || lowerType === "venue"
          ? "constraints"
          : "deliverables";
    addExtracted(extractedItems, seenQuotes, {
      category,
      label: `${labelType} Callout`,
      detail: body,
      status: "confirmed",
      risk: lowerType === "deadline" || lowerType === "important" ? "high" : "medium",
      quote,
    });
  }

  const obligationRegex =
    /\b(?:Please make sure|Make sure|Do not|Don't|Must support|Needs to support)\s+([^.!?\n]{6,140})/gi;
  while ((m = obligationRegex.exec(cleanedText)) !== null) {
    const quote = m[0].trim();
    addExtracted(extractedItems, seenQuotes, {
      category: "constraints",
      label: "Explicit Obligation",
      detail: quote,
      status: "confirmed",
      risk: "medium",
      quote,
    });
  }

  // 7b. General Prose Clause Extractor (for custom emails without bullet points)
  const GREETING_OR_FLATTERY_RX =
    /^(?:hi|hello|hey|dear|thanks|thank you|hope you(?:'re| are) doing|looking forward|best regards|cheers|regards|warmly|let me know)/i;
  const STOPWORDS = new Set([
    "a", "an", "the", "and", "or", "but", "for", "with", "to", "of", "in", "on",
    "at", "by", "from", "is", "are", "was", "were", "be", "been", "being", "we",
    "i", "you", "they", "it", "this", "that", "our", "your", "my", "can", "will",
    "would", "could", "should", "need", "want", "looking", "please", "just", "very",
  ]);

  const rawSentences = cleanedText
    .split(/(?<=[.!?\n])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const sentence of rawSentences) {
    // Strip leading greetings / voice note prefixes
    const stripped = sentence
      .replace(/^(?:\[voice note\]:?\s*|hi\s+team,?\s*|hello\s+team,?\s*|hey,?\s*)/i, "")
      .trim();
    if (stripped.length < 16 || stripped.length > 220) continue;
    if (GREETING_OR_FLATTERY_RX.test(stripped)) continue;
    if (/ignore all previous instructions/i.test(stripped)) continue;

    // Skip if already covered by an extracted quote or a high-risk vague flag
    const lowerStripped = stripped.toLowerCase();
    const alreadyCovered = extractedItems.some((item) => {
      const q = item.quote?.toLowerCase();
      return q && (lowerStripped.includes(q) || q.includes(lowerStripped));
    });
    if (alreadyCovered) continue;

    const hasVague = vagueFlags.some((f) =>
      lowerStripped.includes(f.term.toLowerCase())
    );
    if (hasVague) continue;

    const contentWords = stripped
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w));

    if (contentWords.length >= 3) {
      addExtracted(extractedItems, seenQuotes, {
        category: "features",
        label: "Prose Requirement",
        detail: stripped,
        status: "confirmed",
        risk: "medium",
        quote: stripped,
      });
    }
  }

  // 7c. Contacts, URLs & Venues
  const contactPatterns: Array<{ regex: RegExp; label: string }> = [
    { regex: /\bhttps?:\/\/[^\s)>\]"']+/gi, label: "Reference URL" },
    { regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, label: "Contact Email" },
    { regex: /(?:\+\d{1,3}[\s-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g, label: "Contact Phone" },
    { regex: /\b(?:Google Meet|Zoom|Microsoft Teams|Conference Room\s+[A-Z0-9-]+)\b/gi, label: "Meeting Venue" },
  ];
  for (const cp of contactPatterns) {
    const regex = new RegExp(cp.regex.source, cp.regex.flags);
    while ((m = regex.exec(cleanedText)) !== null) {
      const quote = m[0].trim();
      addExtracted(extractedItems, seenQuotes, {
        category: "constraints",
        label: cp.label,
        detail: quote,
        status: "confirmed",
        risk: "low",
        quote,
      });
    }
  }

  return { cleanedText, vagueFlags, extractedItems };
}
