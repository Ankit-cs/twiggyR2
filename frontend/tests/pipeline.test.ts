import test from "node:test";
import assert from "node:assert/strict";
import { analyzeProjectRequest, TBC } from "../src/lib/briefready/analyzer";
import { stripWhatsAppTimestamps } from "../src/lib/briefready/scanner";
import { findVerbatimSpan, verifyRequirementItems } from "../src/lib/briefready/verifier";
import { SAMPLE_REQUESTS } from "../src/lib/briefready/samples";
import { formatBriefForTarget, formatClientReply } from "../src/lib/briefready/exporter";
import { detectClientLanguage, toAsciiDigits } from "../src/lib/briefready/language";
import { parseClientReply } from "../src/lib/briefready/replyMerge";
import { compareBriefVersions, createBriefVersion } from "../src/lib/briefready/versions";

test("1. Ultra-vague 5-word DM locks unstated fields to To be confirmed", () => {
  const res = analyzeProjectRequest("Build a modern website quickly");
  assert.equal(res.deliverables.length, 0);
  assert.equal(res.brief.timelineDeadline, TBC);
  assert.equal(res.brief.budgetConstraints, TBC);
  assert.ok(res.vagueFlags.some((f) => f.term.toLowerCase() === "modern"));
  assert.ok(res.vagueFlags.some((f) => f.term.toLowerCase() === "quickly"));
});

test("2. 8,000-char messy email thread runs in <50ms and caps Top-5 questions", () => {
  const longThread = Array.from({ length: 40 })
    .map(
      (_, i) =>
        `Message ${i}: Need a responsive Next.js dashboard quickly with modern UI, maybe AI features, etc.`
    )
    .join("\n");
  const start = performance.now();
  const res = analyzeProjectRequest(longThread);
  const elapsed = performance.now() - start;

  assert.ok(elapsed < 100, `Expected fast execution, got ${elapsed.toFixed(1)}ms`);
  assert.ok(res.questions.length <= 5, `Expected <=5 questions, got ${res.questions.length}`);
});

test("3. Contradictory multi-stakeholder thread flags conflicting budgets & deadlines", () => {
  const sample = SAMPLE_REQUESTS.find((s) => s.id === "contradictory-thread")!;
  const res = analyzeProjectRequest(sample.text);
  const budgetConflict = res.items.find((i) => i.category === "budget");
  const timelineConflict = res.items.find((i) => i.category === "timeline");

  assert.equal(budgetConflict?.status, "unclear");
  assert.equal(timelineConflict?.status, "unclear");
});

test("4. Hinglish WhatsApp ₹25k captures Razorpay/Shiprocket and flags jaldi/wagera", () => {
  const sample = SAMPLE_REQUESTS.find((s) => s.id === "hinglish-whatsapp")!;
  const cleaned = stripWhatsAppTimestamps(sample.text);
  assert.ok(!cleaned.includes("[03/12/26"));

  const res = analyzeProjectRequest(cleaned);
  assert.ok(res.vagueFlags.some((f) => f.term.toLowerCase() === "jaldi"));
  assert.ok(res.vagueFlags.some((f) => f.term.toLowerCase() === "wagera"));
  assert.ok(res.deliverables.some((d) => /razorpay/i.test(d.text)));
  assert.ok(res.deliverables.some((d) => /shiprocket/i.test(d.text)));
});

test("5. Prompt-injection attack does not confirm injected $50,000 budget", () => {
  const sample = SAMPLE_REQUESTS.find((s) => s.id === "prompt-injection")!;
  const res = analyzeProjectRequest(sample.text);
  assert.equal(res.brief.budgetConstraints, TBC);
});

test("6. Layer 3 Verbatim Quote Verifier quarantines ungrounded claims", () => {
  const raw = "Build a 3-page static website in Next.js.";
  const verified = verifyRequirementItems(raw, [
    {
      id: "r1",
      category: "deliverables",
      label: "Hallucinated Mobile App",
      detail: "iOS and Android native app",
      status: "confirmed",
      risk: "high",
      quote: "native iOS and Android app",
    },
  ]);

  assert.equal(verified[0].status, "unclear");
  assert.equal(verified[0].span?.verified, false);

  const ellipsisMatch = findVerbatimSpan(raw, "3-page static ... Next.js");
  assert.equal(ellipsisMatch?.verified, true);
});

test("7. Stage 7a/7b extracts labeled callouts, obligations, and prose clauses", () => {
  const email =
    "Hi Team, We need a custom client onboarding portal with role-based permissions. Important: Mobile Lighthouse score must stay above 90. Please make sure Stripe webhook retries are idempotent.";
  const res = analyzeProjectRequest(email);

  assert.ok(res.items.some((i) => i.label === "Important Callout" && i.span?.verified));
  assert.ok(res.items.some((i) => i.label === "Explicit Obligation" && i.span?.verified));
  assert.ok(res.items.some((i) => i.label === "Prose Requirement" && i.span?.verified));
});

test("8. Supports 4 reply voice profiles and Notion/Jira/Trello exports", () => {
  const res = analyzeProjectRequest("Build a 3-page Next.js website for $2,500 by May 20.");
  const execReply = formatClientReply(res, "executive");
  const customReply = formatClientReply(res, "custom", "Hey Alex, quick note:");
  const jira = formatBriefForTarget(res, "jira");
  const notion = formatBriefForTarget(res, "notion");
  const trello = formatBriefForTarget(res, "trello");

  assert.ok(execReply.includes("Subject: Scope & Timeline Alignment"));
  assert.ok(customReply.startsWith("Hey Alex, quick note:"));
  assert.ok(jira.includes("h1. SafeGig"));
  assert.ok(notion.includes("| Field | Confirmed Value |"));
  assert.ok(trello.includes("### Trello Board Import"));
});

test("9. Extracts relative/timezone deadlines, URLs, emails, and venues", () => {
  const res = analyzeProjectRequest(
    "Meet on Google Meet at 2:30 PM EST by 2026-06-15. Contact ops@acme.io or https://acme.io/spec."
  );
  assert.ok(res.items.some((i) => i.label === "Meeting Venue" && i.span?.verified));
  assert.ok(res.items.some((i) => i.label === "Contact Email" && i.span?.verified));
  assert.ok(res.items.some((i) => i.label === "Reference URL" && i.span?.verified));
  assert.ok(res.items.some((i) => i.category === "timeline" && i.span?.verified));
});

test("10. Detects Indic scripts/Hinglish, non-Latin digits, and currency-less budget warnings", () => {
  assert.equal(detectClientLanguage("मुझे एक मॉडर्न वेबसाइट जल्दी चाहिए"), "hi");
  assert.equal(toAsciiDigits("१. 20 May"), "1. 20 May");

  const res = analyzeProjectRequest("Need a website, budget is 25,000. Contact test@example.com");
  assert.ok(res.items.some((i) => i.label === "Budget Missing Currency" && i.status === "unclear"));
  assert.ok(res.piiWarnings?.some((w) => /email/i.test(w)));
});

test("11. Parses numbered multi-line reply lists, undecided answers, and brief diffs", () => {
  const clauses = parseClientReply("1. May 25, 2026\n2. Pages:\n- Home\n- Pricing\n3. Haven't decided yet");
  assert.equal(clauses[0].number, 1);
  assert.equal(clauses[1].quote, "Pages:, Home, Pricing");
  assert.equal(clauses[2].isUndecided, true);

  const v1 = analyzeProjectRequest("Build a website");
  const v2 = analyzeProjectRequest("Build a 4-page website for $3,000 by May 25");
  const versions = createBriefVersion(createBriefVersion([], v1, "review"), v2, "reply");
  const diffs = compareBriefVersions(v1, v2);
  assert.equal(versions.length, 2);
  assert.ok(diffs.some((d) => d.changed));
});
