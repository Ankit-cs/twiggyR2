import { BriefAnalysis, ExportTarget, ReplyTone } from "@/types/briefready";
import { CLIENT_LANGUAGE_GREETINGS, ClientLanguage } from "./language";

export function formatClientReply(
  analysis: BriefAnalysis,
  tone: ReplyTone,
  customToneSample?: string,
  replyLanguage: ClientLanguage = "en"
): string {
  const { deliverables, questions, brief } = analysis;

  const confirmedLines =
    deliverables.length > 0
      ? deliverables.map((d) => `- ${d.text}`).join("\n")
      : "- Initial project scope (pending details below)";

  const questionLines =
    questions.length > 0
      ? questions.map((q, idx) => `${idx + 1}. ${q.question}`).join("\n")
      : "No open questions — everything looks ready to quote!";

  const timelineNote =
    brief.timelineDeadline !== "To be confirmed"
      ? `\nTarget timeline noted: ${brief.timelineDeadline}`
      : "";

  if (tone === "executive") {
    return `Subject: Scope & Timeline Alignment — Action Items Before Sign-Off

Confirmed Scope:
${confirmedLines}${timelineNote}

Open Decisions Required to Lock Quote (${questions.length}):
${questionLines}

Please reply with confirmations on the items above so we can freeze scope and issue the final milestone schedule.`;
  }

  if (tone === "custom" && customToneSample?.trim()) {
    const sampleFirstLine = customToneSample.trim().split(/\r?\n/)[0]?.slice(0, 120) || "Hi there,";
    return `${sampleFirstLine}

Here is what is confirmed from your message:
${confirmedLines}${timelineNote}

Before locking the final quote, please confirm:
${questionLines}

Thanks!`;
  }

  const langPack = CLIENT_LANGUAGE_GREETINGS[replyLanguage] ?? CLIENT_LANGUAGE_GREETINGS.en;
  const greeting =
    replyLanguage !== "en"
      ? langPack.greeting
      : tone === "casual"
        ? "Hey! Thanks for sending this over — excited to help."
        : "Hello, thank you for sharing your project details.";

  const introLine =
    replyLanguage !== "en"
      ? langPack.intro
      : `Before I send a final quote, could you confirm ${questions.length || "a few"} quick details?`;

  const closing =
    replyLanguage !== "en"
      ? langPack.closing
      : tone === "casual"
        ? "Once you reply with these quick details, I can lock in the exact timeline and quote for you!"
        : "Once these items are confirmed, I will send over a finalized scope, timeline, and fixed quote.";

  return `${greeting}

Here is what I have confirmed so far:
${confirmedLines}${timelineNote}

${introLine}
${questionLines}

${closing}`;
}

export function formatBriefForTarget(
  analysis: BriefAnalysis,
  target: ExportTarget = "markdown"
): string {
  if (target === "markdown") {
    return formatBriefMarkdown(analysis);
  }

  const { brief, deliverables, questions, readiness } = analysis;

  if (target === "jira") {
    const deliv =
      deliverables.length > 0
        ? deliverables
            .map((d) => `* [${d.checked ? "x" : " "}] ${d.text}\n{quote}${d.quote}{quote}`)
            .join("\n")
        : "* _No confirmed deliverables yet — clarify open questions first._";
    const qs =
      questions.length > 0
        ? questions.map((q) => `# *[${q.risk.toUpperCase()}]* ${q.question}`).join("\n")
        : "# None";
    return `h1. SafeGig — Evidence-Grounded Project Brief
*Scope Freeze Readiness:* ${readiness.score}% (${readiness.statusLabel}) | *Verified Quotes:* ${readiness.verifiedQuotesCount}/${readiness.totalQuotesCount}

h2. Structured Brief
* *Project Goal:* ${brief.projectGoal}
* *Target Audience:* ${brief.targetAudience}
* *Deliverables & Pages:* ${brief.deliverablesSummary}
* *Core Features:* ${brief.coreFeatures}
* *Content Ownership:* ${brief.contentOwnership}
* *Timeline & Deadline:* ${brief.timelineDeadline}
* *Budget & Constraints:* ${brief.budgetConstraints}
* *Definition of Done:* ${brief.definitionOfDone}

h2. Confirmed Deliverables
${deliv}

h2. Prioritized Client Questions (Top ${questions.length})
${qs}
`;
  }

  if (target === "trello") {
    const cards =
      deliverables.length > 0
        ? deliverables.map((d) => `- [${d.checked ? "x" : " "}] ${d.text} (Quote: "${d.quote}")`).join("\n")
        : "- [ ] Clarify initial deliverables with client";
    const blockers =
      questions.length > 0
        ? questions.map((q) => `- [ ] [${q.risk.toUpperCase()}] ${q.question}`).join("\n")
        : "- [x] No open blockers";
    return `### Trello Board Import — SafeGig Brief (${readiness.score}% Ready)

**List: Confirmed Deliverables**
${cards}

**List: Scope Blockers & Client Questions**
${blockers}

**Card: Brief Constraints**
- Timeline: ${brief.timelineDeadline}
- Budget: ${brief.budgetConstraints}
- Content Ownership: ${brief.contentOwnership}
`;
  }

  // Notion format
  const notionDeliv =
    deliverables.length > 0
      ? deliverables
          .map((d) => `- [${d.checked ? "x" : " "}] **${d.text}**\n  > "${d.quote}"`)
          .join("\n")
      : "- [ ] *Pending client clarification*";
  const notionQs =
    questions.length > 0
      ? questions.map((q, idx) => `${idx + 1}. \`${q.risk.toUpperCase()}\` ${q.question}`).join("\n")
      : "No open questions.";

  return `# SafeGig — Evidence-Grounded Project Brief

> **Scope Freeze Readiness:** ${readiness.score}% (${readiness.statusLabel}) · **Verified Quotes:** ${readiness.verifiedQuotesCount}/${readiness.totalQuotesCount}

## Brief Summary
| Field | Confirmed Value |
| --- | --- |
| **Project Goal** | ${brief.projectGoal} |
| **Target Audience** | ${brief.targetAudience} |
| **Deliverables** | ${brief.deliverablesSummary} |
| **Core Features** | ${brief.coreFeatures} |
| **Content Ownership** | ${brief.contentOwnership} |
| **Timeline** | ${brief.timelineDeadline} |
| **Budget** | ${brief.budgetConstraints} |
| **Definition of Done** | ${brief.definitionOfDone} |

## Confirmed Deliverables Checklist
${notionDeliv}

## Open Client Questions (Top ${questions.length})
${notionQs}
`;
}

export function openA4SignOffPrint(analysis: BriefAnalysis): void {
  if (typeof window === "undefined") return;
  const { brief, items, questions, readiness } = analysis;
  const reqRows = items
    .filter((i) => i.status !== "missing")
    .map(
      (i) => `<tr>
        <td style="padding:6px 8px;border:1px solid #d4d4d8;"><strong>${i.label}</strong><br/><span style="color:#52525b;font-size:12px;">${i.detail}</span></td>
        <td style="padding:6px 8px;border:1px solid #d4d4d8;font-size:12px;">${i.span?.verified ? '<span style="color:#15803d;font-weight:600;">[Verified]</span>' : '<span style="color:#b45309;font-weight:600;">[Unclear]</span>'} ${i.quote ? `"${i.quote}"` : "—"}</td>
      </tr>`
    )
    .join("");
  const qRows = questions
    .map((q, idx) => `<li><strong>[${q.risk.toUpperCase()}]</strong> ${q.question}</li>`)
    .join("");

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>SafeGig — A4 Client Sign-Off Brief</title>
<style>@page{size:A4;margin:18mm;}body{font-family:Arial,sans-serif;color:#18181b;line-height:1.45;font-size:13px;}h1{font-size:20px;margin:0 0 6px;}table{width:100%;border-collapse:collapse;margin:12px 0;}</style>
</head><body>
  <h1>SafeGig — Client Sign-Off Brief</h1>
  <p style="margin:0 0 12px;color:#52525b;">Scope Freeze Readiness: <strong>${readiness.score}% (${readiness.statusLabel})</strong> &middot; Verified Quotes: <strong>${readiness.verifiedQuotesCount}/${readiness.totalQuotesCount}</strong></p>
  <table>
    <tr><th align="left" style="padding:6px 8px;border:1px solid #d4d4d8;background:#f4f4f5;">Requirement</th><th align="left" style="padding:6px 8px;border:1px solid #d4d4d8;background:#f4f4f5;">Evidence &amp; Grounding</th></tr>
    ${reqRows || '<tr><td colspan="2" style="padding:8px;border:1px solid #d4d4d8;">No confirmed items yet.</td></tr>'}
  </table>
  <p><strong>Timeline:</strong> ${brief.timelineDeadline} &nbsp;|&nbsp; <strong>Budget:</strong> ${brief.budgetConstraints}</p>
  <h3>Open Questions (${questions.length})</h3>
  <ol>${qRows || "<li>No open questions — ready for sign-off.</li>"}</ol>
  <div style="margin-top:32px;display:flex;justify-content:space-between;gap:24px;">
    <div style="flex:1;border-top:1px solid #18181b;padding-top:6px;">Client Signature &amp; Date</div>
    <div style="flex:1;border-top:1px solid #18181b;padding-top:6px;">Freelancer / Studio Signature &amp; Date</div>
  </div>
  <script>window.onload=function(){window.print();}</script>
</body></html>`;

  const w = window.open("", "_blank", "width=860,height=960");
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}

export function formatBriefMarkdown(analysis: BriefAnalysis): string {
  const { brief, deliverables, questions, readiness } = analysis;

  const deliverablesMd =
    deliverables.length > 0
      ? deliverables
          .map((d) => `- [${d.checked ? "x" : " "}] ${d.text} *(Quote: "${d.quote}")*`)
          .join("\n")
      : "- *No confirmed deliverables yet — clarify open questions first.*";

  const questionsMd =
    questions.length > 0
      ? questions.map((q, idx) => `${idx + 1}. **[${q.risk.toUpperCase()} RISK]** ${q.question}`).join("\n")
      : "None";

  return `# SafeGig — Evidence-Grounded Project Brief
**Scope Freeze Readiness:** ${readiness.score}% (${readiness.statusLabel})  
**Verified Quotes:** ${readiness.verifiedQuotesCount}/${readiness.totalQuotesCount}

## Structured Brief
- **Project Goal:** ${brief.projectGoal}
- **Target Audience:** ${brief.targetAudience}
- **Deliverables & Pages:** ${brief.deliverablesSummary}
- **Core Features:** ${brief.coreFeatures}
- **Content & Asset Ownership:** ${brief.contentOwnership}
- **Timeline & Deadline:** ${brief.timelineDeadline}
- **Budget & Constraints:** ${brief.budgetConstraints}
- **Definition of Done:** ${brief.definitionOfDone}

## Confirmed Deliverables Checklist
${deliverablesMd}

## Prioritized Client Questions (Top ${questions.length})
${questionsMd}
`;
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadSOWDoc(params: {
  title: string;
  clientName: string;
  budget: string;
  deadline: string;
  milestones: Array<{ title: string; amount: string; dueDate: string }>;
  freelancerSignedBy?: string;
  clientSignedBy?: string;
}): void {
  const milestoneRows = params.milestones
    .map((m) => `<li><strong>${m.title}</strong> — ${m.amount} (Due: ${m.dueDate || "TBD"})</li>`)
    .join("");
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Statement of Work — ${params.title}</title></head>
<body style="font-family: Arial, sans-serif; color: #1E1E1C; max-width: 720px; margin: 40px auto; line-height: 1.5;">
  <h1 style="border-bottom: 2px solid #2F6BFF; padding-bottom: 8px;">Statement of Work (SOW)</h1>
  <p><strong>Project:</strong> ${params.title}</p>
  <p><strong>Client:</strong> ${params.clientName}</p>
  <p><strong>Approved Budget:</strong> ${params.budget}</p>
  <p><strong>Target Deadline:</strong> ${params.deadline || "TBD"}</p>
  <h2>Confirmed Deliverables &amp; Milestones</h2>
  <ul>${milestoneRows || "<li>To be confirmed</li>"}</ul>
  <h2>Signatures</h2>
  <p><strong>Freelancer / Studio:</strong> ${params.freelancerSignedBy || "Pending"}</p>
  <p><strong>Client:</strong> ${params.clientSignedBy || "Pending"}</p>
</body></html>`;

  const slug = params.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "sow";
  downloadTextFile(`${slug}-sow.doc`, html, "application/msword");
}
