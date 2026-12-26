"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  Edit3,
  Eye,
  EyeOff,
  FileDown,
  FolderPlus,
  HelpCircle,
  History,
  ListChecks,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  BriefAnalysis,
  DeliverableItem,
  ExportTarget,
  ReplyTone,
  StructuredBrief,
} from "@/types/briefready";
import {
  analyzeProjectRequest,
  computeReadinessMetrics,
  GUIDED_DEFAULTS,
  MAX_INPUT_CHARS,
  TBC,
} from "@/lib/briefready/analyzer";
import { ClientLanguage, languageName } from "@/lib/briefready/language";
import { mapReplyClausesToItems, parseClientReply } from "@/lib/briefready/replyMerge";
import {
  BriefVersion,
  CAUSE_LABEL,
  compareBriefVersions,
  createBriefVersion,
} from "@/lib/briefready/versions";
import { detectLocalAICapabilities, runLayeredLocalAudit } from "@/lib/briefready/localAi";
import { extractTextFromFile } from "@/lib/briefready/fileParser";
import { stripWhatsAppTimestamps } from "@/lib/briefready/scanner";
import { countQuarantinedItems } from "@/lib/briefready/verifier";
import { useSaaS } from "@/context/SaaSContext";
import { SAMPLE_REQUESTS } from "@/lib/briefready/samples";
import {
  downloadTextFile,
  formatBriefForTarget,
  formatClientReply,
  openA4SignOffPrint,
} from "@/lib/briefready/exporter";
import { saveBriefToBackend } from "@/lib/briefready/api";
import {
  enqueueBriefSync,
  flushBriefSyncQueue,
  loadSyncQueue,
} from "@/lib/briefready/syncQueue";
import { EvidenceXRay } from "./EvidenceXRay";
import { ProcessingOverlay } from "./ProcessingOverlay";
import { QuoteTetherOverlay } from "./QuoteTetherOverlay";
import { VoiceInputBar } from "./VoiceInputBar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

const STORAGE_KEY = "briefready_session_v1";
const SAVED_BRIEFS_KEY = "briefready_saved_briefs_v1";

interface SavedBriefSlot {
  id: string;
  title: string;
  savedAt: string;
  analysis: BriefAnalysis;
}

type RightTab = "audit" | "brief" | "checklist" | "reply";

const BRIEF_FIELD_LABELS: Array<{
  key: keyof StructuredBrief;
  label: string;
}> = [
  { key: "projectGoal", label: "Project Goal" },
  { key: "targetAudience", label: "Target Audience" },
  { key: "deliverablesSummary", label: "Deliverables & Pages" },
  { key: "coreFeatures", label: "Core Features" },
  { key: "contentOwnership", label: "Content & Asset Ownership" },
  { key: "timelineDeadline", label: "Timeline & Deadline" },
  { key: "budgetConstraints", label: "Budget & Constraints" },
  { key: "definitionOfDone", label: "Definition of Done" },
];

export function BriefReadyWorkspace() {
  const { state: saasState, attachBriefToProject, importDeliverablesAsMilestones } = useSaaS();
  const [rawText, setRawText] = useState<string>(SAMPLE_REQUESTS[0].text);
  const [analysis, setAnalysis] = useState<BriefAnalysis | null>(null);
  const [leftMode, setLeftMode] = useState<"edit" | "xray">("xray");
  const [rightTab, setRightTab] = useState<RightTab>("audit");
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [tone, setTone] = useState<ReplyTone>("casual");
  const [customToneSample, setCustomToneSample] = useState("");
  const [exportTarget, setExportTarget] = useState<ExportTarget>("markdown");
  const [zeroTrace, setZeroTrace] = useState(false);
  const [savedBriefs, setSavedBriefs] = useState<SavedBriefSlot[]>([]);
  const [activeSlotId, setActiveSlotId] = useState<string>("");
  const [replyLang, setReplyLang] = useState<ClientLanguage>("en");
  const [versions, setVersions] = useState<BriefVersion[]>([]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [compareVersionId, setCompareVersionId] = useState<string>("");
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [queuedSyncCount, setQueuedSyncCount] = useState<number>(0);
  const [processingLabel, setProcessingLabel] = useState<string | null>(null);
  const [auditFilter, setAuditFilter] = useState<"all" | "confirmed" | "flagged">("all");
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({});
  const [brandHeadingFont, setBrandHeadingFont] = useState("Inter / Sans");
  const [brandColors, setBrandColors] = useState(["#2F6BFF", "#1E1E1C", "#D8CBB3", "#22C55E"]);
  const [brandButtonStyle, setBrandButtonStyle] = useState<"rounded" | "pill" | "sharp">("rounded");
  const [projectTypeTags, setProjectTypeTags] = useState<string[]>(["Web App", "Dashboard"]);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [newDeliverable, setNewDeliverable] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const [aiModeLabel, setAiModeLabel] = useState<string>("Detecting WebGPU/WASM...");
  const [targetProjectId, setTargetProjectId] = useState<string>("");
  const [projectSavedMsg, setProjectSavedMsg] = useState<string | null>(null);
  const [milestoneNotice, setMilestoneNotice] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [past, setPast] = useState<BriefAnalysis[]>([]);
  const [future, setFuture] = useState<BriefAnalysis[]>([]);
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [contrastOpen, setContrastOpen] = useState(false);
  const [replyModalOpen, setReplyModalOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceGridRef = useRef<HTMLDivElement | null>(null);

  const commitAnalysis = (next: BriefAnalysis, isManualEdit = false) => {
    if (analysis) {
      setPast((prev) => [...prev.slice(-19), analysis]);
      setFuture([]);
    }
    setAnalysis(next);
    if (isManualEdit) setHasManualEdits(true);
  };

  const handleUndo = () => {
    if (past.length === 0 || !analysis) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [analysis, ...f]);
    setAnalysis(prev);
  };

  const handleRedo = () => {
    if (future.length === 0 || !analysis) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p, analysis]);
    setAnalysis(next);
  };

  useEffect(() => {
    void detectLocalAICapabilities().then((cap) => setAiModeLabel(cap.modeLabel));
  }, []);

  useEffect(() => {
    if (!targetProjectId && saasState.projects[0]) {
      setTargetProjectId(saasState.projects[0].id);
    }
  }, [saasState.projects, targetProjectId]);

  useEffect(() => {
    try {
      const savedSlots = localStorage.getItem(SAVED_BRIEFS_KEY);
      if (savedSlots) {
        const parsedSlots = JSON.parse(savedSlots) as SavedBriefSlot[];
        if (Array.isArray(parsedSlots)) setSavedBriefs(parsedSlots);
      }
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as BriefAnalysis;
        if (parsed && parsed.rawText) {
          setRawText(parsed.rawText);
          setAnalysis(parsed);
          return;
        }
      }
    } catch {
      // Ignore corrupted localStorage
    }
    setAnalysis(analyzeProjectRequest(SAMPLE_REQUESTS[0].text));
  }, []);

  const persistSlots = (slots: SavedBriefSlot[]) => {
    setSavedBriefs(slots);
    if (zeroTrace) return;
    try {
      localStorage.setItem(SAVED_BRIEFS_KEY, JSON.stringify(slots));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleSaveBriefSlot = () => {
    if (!analysis) return;
    const firstLine =
      analysis.rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find(Boolean)
        ?.slice(0, 36) || "Untitled Brief";
    const slot: SavedBriefSlot = {
      id: `slot-${Date.now()}`,
      title: `${firstLine} (${analysis.readiness.score}%)`,
      savedAt: new Date().toISOString(),
      analysis,
    };
    const next = [slot, ...savedBriefs.slice(0, 14)];
    persistSlots(next);
    setActiveSlotId(slot.id);
  };

  const handleSelectBriefSlot = (slotId: string) => {
    setActiveSlotId(slotId);
    const found = savedBriefs.find((s) => s.id === slotId);
    if (!found) return;
    setRawText(found.analysis.rawText);
    commitAnalysis(found.analysis, false);
    setLeftMode("xray");
    setActiveItemId(null);
  };

  const handleResolveAuditItem = (itemId: string) => {
    if (!analysis) return;
    const nextItems = analysis.items.map((it) =>
      it.id === itemId
        ? {
            ...it,
            status: "confirmed" as const,
            detail: it.detail === TBC ? "Resolved inline by reviewer" : it.detail,
            reason: "Marked resolved inline.",
          }
        : it
    );
    const nextReadiness = computeReadinessMetrics(analysis.brief, nextItems);
    commitAnalysis(
      {
        ...analysis,
        items: nextItems,
        readiness: nextReadiness,
      },
      true
    );
  };

  useEffect(() => {
    if (!analysis) return;
    if (zeroTrace) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
      return;
    }
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(analysis));
      } catch {
        // Ignore storage quota errors
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [analysis, zeroTrace]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    setQueuedSyncCount(loadSyncQueue().length);

    const handleOnline = async () => {
      setIsOnline(true);
      const { flushed, remaining } = await flushBriefSyncQueue();
      setQueuedSyncCount(remaining);
      if (flushed > 0) {
        setSyncStatus(`Synced ${flushed} queued`);
        setTimeout(() => setSyncStatus(null), 3000);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!hasManualEdits) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasManualEdits]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSpeak = (key: string, text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingKey === key) {
      window.speechSynthesis.cancel();
      setSpeakingKey(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => setSpeakingKey(null);
    utterance.onerror = () => setSpeakingKey(null);
    setSpeakingKey(key);
    window.speechSynthesis.speak(utterance);
  };

  const handleAnalyze = (textToAnalyze = rawText, force = false) => {
    if (!textToAnalyze.trim()) return;
    if (
      !force &&
      hasManualEdits &&
      typeof window !== "undefined" &&
      !window.confirm("You have manual inline edits. Re-analyzing will replace them—continue?")
    ) {
      return;
    }
    const syncResult = analyzeProjectRequest(textToAnalyze);
    commitAnalysis(syncResult, false);
    if (syncResult.detectedLanguage) setReplyLang(syncResult.detectedLanguage);
    setVersions((prev) => createBriefVersion(prev, syncResult, "review"));
    setHasManualEdits(false);
    setLeftMode("xray");
    setActiveItemId(null);
    setProcessingLabel("3-Layer Audit in Progress");
    setTimeout(() => setProcessingLabel(null), 650);
    void runLayeredLocalAudit(textToAnalyze).then(({ analysis: layered, capabilities }) => {
      setAnalysis(layered);
      setAiModeLabel(capabilities.modeLabel);
    });
  };

  const handleApplyGuidedDefault = (
    itemId: string,
    category: keyof StructuredBrief | string,
    chosenValue: string
  ) => {
    if (!analysis) return;
    const nextItems = analysis.items.map((it) =>
      it.id === itemId
        ? {
            ...it,
            status: "assumed" as const,
            assumedAccepted: false,
            detail: chosenValue,
            reason: "Guided Default applied — tick to confirm before sign-off.",
          }
        : it
    );
    const nextBrief = { ...analysis.brief };
    if (category === "deliverables" && nextBrief.deliverablesSummary === TBC) {
      nextBrief.deliverablesSummary = chosenValue;
    } else if (category === "timeline" && nextBrief.timelineDeadline === TBC) {
      nextBrief.timelineDeadline = chosenValue;
    } else if (category === "budget" && nextBrief.budgetConstraints === TBC) {
      nextBrief.budgetConstraints = chosenValue;
    } else if (category === "content" && nextBrief.contentOwnership === TBC) {
      nextBrief.contentOwnership = chosenValue;
    } else if (category === "acceptance" && nextBrief.definitionOfDone === TBC) {
      nextBrief.definitionOfDone = chosenValue;
    }
    const nextReadiness = computeReadinessMetrics(nextBrief, nextItems);
    const updated = { ...analysis, brief: nextBrief, items: nextItems, readiness: nextReadiness };
    commitAnalysis(updated, true);
  };

  const handleAcceptAssumption = (itemId: string) => {
    if (!analysis) return;
    const nextItems = analysis.items.map((it) =>
      it.id === itemId
        ? {
            ...it,
            status: "confirmed" as const,
            assumedAccepted: true,
            reason: "Accepted by reviewer.",
          }
        : it
    );
    const nextReadiness = computeReadinessMetrics(analysis.brief, nextItems);
    commitAnalysis({ ...analysis, items: nextItems, readiness: nextReadiness }, true);
  };

  const handleRestoreVersion = (ver: BriefVersion) => {
    setRawText(ver.analysis.rawText);
    commitAnalysis(ver.analysis, false);
    setVersions((prev) =>
      createBriefVersion(prev, ver.analysis, "restore", `v${ver.number}`)
    );
    setVersionsOpen(false);
  };

  const handleMergeClientReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!analysis || !replyText.trim()) return;
    const combinedRaw = `${rawText}\n\n[Client Follow-Up]\n${replyText.trim()}`;
    const replyAudit = analyzeProjectRequest(replyText.trim());
    const clauses = parseClientReply(replyText.trim());
    const mergedBrief: StructuredBrief = { ...analysis.brief };
    (Object.keys(mergedBrief) as Array<keyof StructuredBrief>).forEach((key) => {
      if (mergedBrief[key] === TBC && replyAudit.brief[key] !== TBC) {
        mergedBrief[key] = replyAudit.brief[key];
      }
    });
    let mergedItems = mapReplyClausesToItems(
      clauses,
      analysis.questions,
      analysis.items
    );
    for (const item of replyAudit.items) {
      if (
        item.status === "confirmed" &&
        !mergedItems.some((m) => m.detail.toLowerCase() === item.detail.toLowerCase())
      ) {
        mergedItems = [...mergedItems, item];
      }
    }
    const mergedDeliverables = [...analysis.deliverables];
    for (const d of replyAudit.deliverables) {
      if (!mergedDeliverables.some((m) => m.text.toLowerCase() === d.text.toLowerCase())) {
        mergedDeliverables.push(d);
      }
    }
    const nextReadiness = computeReadinessMetrics(mergedBrief, mergedItems);
    const nextAnalysis: BriefAnalysis = {
      ...analysis,
      rawText: combinedRaw,
      brief: mergedBrief,
      items: mergedItems,
      deliverables: mergedDeliverables,
      readiness: nextReadiness,
    };
    setRawText(combinedRaw);
    commitAnalysis(nextAnalysis, true);
    setVersions((prev) => createBriefVersion(prev, nextAnalysis, "reply", replyText.trim().slice(0, 80)));
    setReplyText("");
    setReplyModalOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setProcessingLabel(`Parsing ${file.name}...`);
    try {
      const extracted = await extractTextFromFile(file);
      const clipped = extracted.slice(0, MAX_INPUT_CHARS);
      setRawText(clipped);
      handleAnalyze(clipped);
    } catch (err) {
      setProcessingLabel(null);
      setFileError(err instanceof Error ? err.message : "Failed to parse file.");
    } finally {
      e.target.value = "";
    }
  };

  const handleLoadSample = (sampleText: string) => {
    setRawText(sampleText);
    handleAnalyze(sampleText, true);
  };

  const handleClearSession = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setRawText("");
    setAnalysis(null);
    setLeftMode("edit");
    setActiveItemId(null);
  };

  const handleBriefFieldChange = (key: keyof StructuredBrief, value: string) => {
    if (!analysis) return;
    const updatedBrief: StructuredBrief = {
      ...analysis.brief,
      [key]: value,
    };
    const updatedReadiness = computeReadinessMetrics(updatedBrief, analysis.items);
    commitAnalysis(
      {
        ...analysis,
        brief: updatedBrief,
        readiness: updatedReadiness,
      },
      true
    );
  };

  const handleToggleDeliverable = (id: string) => {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      deliverables: analysis.deliverables.map((d) =>
        d.id === id ? { ...d, checked: !d.checked } : d
      ),
    });
  };

  const handleEditDeliverable = (id: string, text: string) => {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      deliverables: analysis.deliverables.map((d) =>
        d.id === id ? { ...d, text } : d
      ),
    });
  };

  const handleAddDeliverable = () => {
    if (!analysis || !newDeliverable.trim()) return;
    const item: DeliverableItem = {
      id: `deliv-manual-${Date.now()}`,
      text: newDeliverable.trim(),
      quote: "Added manually by user",
      verified: true,
      checked: false,
    };
    setAnalysis({
      ...analysis,
      deliverables: [...analysis.deliverables, item],
    });
    setNewDeliverable("");
  };

  const handleRemoveDeliverable = (id: string) => {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      deliverables: analysis.deliverables.filter((d) => d.id !== id),
    });
  };

  const handleEditQuestion = (id: string, question: string) => {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      questions: analysis.questions.map((q) =>
        q.id === id ? { ...q, question } : q
      ),
    });
  };

  const handleRemoveQuestion = (id: string) => {
    if (!analysis) return;
    setAnalysis({
      ...analysis,
      questions: analysis.questions.filter((q) => q.id !== id),
    });
  };

  const handleAddQuestion = () => {
    if (!analysis || !newQuestion.trim()) return;
    setAnalysis({
      ...analysis,
      questions: [
        ...analysis.questions,
        {
          id: `q-manual-${Date.now()}`,
          question: newQuestion.trim(),
          category: "features",
          risk: "medium",
          riskScore: 20,
          reason: "Added manually by user",
        },
      ],
    });
    setNewQuestion("");
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const clientReplyPreview = useMemo(() => {
    if (!analysis) return "";
    return formatClientReply(analysis, tone, customToneSample, replyLang);
  }, [analysis, tone, customToneSample, replyLang]);

  const effectiveActiveId = hoveredItemId ?? activeItemId;

  const readinessColor =
    !analysis
      ? "bg-[#9C9281]"
      : analysis.readiness.statusLabel === "Ready to Quote"
        ? "bg-[#22C55E]"
        : analysis.readiness.statusLabel === "Needs Clarification"
          ? "bg-[#F59E0B]"
          : "bg-[#EF4444]";

  const readinessBadgeClass =
    !analysis
      ? "border-[#D8CBB3]/25 text-[#9C9281]"
      : analysis.readiness.statusLabel === "Ready to Quote"
        ? "border-[#22C55E]/40 bg-[#22C55E]/15 text-[#86EFAC]"
        : analysis.readiness.statusLabel === "Needs Clarification"
          ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FDE68A]"
          : "border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5]";

  const activeStep =
    rightTab === "audit"
      ? 1
      : rightTab === "brief"
        ? 2
        : rightTab === "checklist"
          ? 3
          : 4;

  return (
    <section id="workspace" className="w-full max-w-7xl mx-auto px-4 sm:px-8 space-y-5">
      <ProcessingOverlay
        visible={processingLabel !== null}
        label={processingLabel ?? undefined}
      />
      {/* 4-Step Stepper + Sample Loader */}
      <div className="rounded-xl border border-[#D8CBB3]/14 bg-[#252522] p-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8CBB3]/12 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-[0.08em]">
            {[
              { step: 1, label: "1. Detect", tab: "audit" as RightTab },
              { step: 2, label: "2. Review", tab: "brief" as RightTab },
              { step: 3, label: "3. Fix", tab: "checklist" as RightTab },
              { step: 4, label: "4. Approve & Send", tab: "reply" as RightTab },
            ].map((s, idx) => (
              <div key={s.step} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => analysis && setRightTab(s.tab)}
                  className={`rounded-md px-3 py-1.5 transition-all cursor-pointer ${
                    activeStep === s.step
                      ? "bg-[#2F6BFF] text-white font-semibold"
                      : "bg-[#1E1E1C] text-[#9C9281] hover:text-[#EFE7D8] border border-[#D8CBB3]/14"
                  }`}
                >
                  {s.label}
                </button>
                {idx < 3 && <span className="text-[#9C9281]">→</span>}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CBB3]/18 bg-[#1E1E1C] px-2.5 py-1 text-[10px] font-mono text-[#9C9281]">
              <Cpu className="w-3 h-3 text-[#22C55E]" />
              {aiModeLabel}
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.docx,.pdf"
              onChange={handleFileUpload}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs"
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              Upload File
            </Button>

            {analysis && saasState.projects.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  value={targetProjectId}
                  onChange={(e) => setTargetProjectId(e.target.value)}
                  className="h-8 rounded-md border border-[#D8CBB3]/25 bg-[#1E1E1C] px-2 text-xs text-[#EFE7D8] max-w-[170px]"
                >
                  {saasState.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (!targetProjectId) return;
                    attachBriefToProject(targetProjectId, analysis);
                    setProjectSavedMsg(targetProjectId);
                    setTimeout(() => setProjectSavedMsg(null), 4000);
                  }}
                  className="rounded-md bg-[#22C55E] hover:bg-[#16A34A] text-black font-semibold cursor-pointer text-xs"
                >
                  <FolderPlus className="w-3.5 h-3.5 mr-1.5" />
                  Save to Project
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setContrastOpen(true)}
              className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5 mr-1.5 text-[#22C55E]" />
              Raw AI vs BriefReady
            </Button>

            {analysis && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReplyModalOpen(true)}
                className="rounded-md border-[#2F6BFF]/40 bg-[#2F6BFF]/10 text-[#7BA4FF] hover:bg-[#2F6BFF]/20 cursor-pointer text-xs"
              >
                + Append Client Reply
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={past.length === 0}
              onClick={handleUndo}
              title="Undo last edit"
              className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={future.length === 0}
              onClick={handleRedo}
              title="Redo edit"
              className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs disabled:opacity-40"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </Button>

            {analysis && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (!isOnline) {
                    const count = enqueueBriefSync(analysis);
                    setQueuedSyncCount(count);
                    setSyncStatus(`Offline (${count} queued)`);
                    return;
                  }
                  setSyncStatus("Saving...");
                  const res = await saveBriefToBackend(analysis);
                  if (res.ok) {
                    setSyncStatus("Saved to Go API");
                    setTimeout(() => setSyncStatus(null), 3000);
                  } else {
                    const count = enqueueBriefSync(analysis);
                    setQueuedSyncCount(count);
                    setSyncStatus(`Queued (${count}) · Local-Only`);
                    setTimeout(() => setSyncStatus(null), 3000);
                  }
                }}
                className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs"
              >
                {syncStatus ?? (queuedSyncCount > 0 ? `Sync Queued (${queuedSyncCount})` : "Save to Backend")}
              </Button>
            )}
            <div className="flex items-center gap-1.5">
              {savedBriefs.length > 0 && (
                <select
                  value={activeSlotId}
                  onChange={(e) => handleSelectBriefSlot(e.target.value)}
                  className="h-8 rounded-md border border-[#D8CBB3]/25 bg-[#1E1E1C] px-2 text-xs text-[#EFE7D8] max-w-[175px]"
                  aria-label="Switch saved brief"
                >
                  <option value="">Saved Briefs ({savedBriefs.length})</option>
                  {savedBriefs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              )}
              {analysis && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSaveBriefSlot}
                  title="Save current brief to local switcher"
                  className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Save Brief
                </Button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setVersionsOpen(true)}
              disabled={versions.length === 0}
              className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs disabled:opacity-40"
            >
              <History className="w-3.5 h-3.5 mr-1.5" />
              Versions ({versions.length})
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZeroTrace((prev) => !prev)}
              title="Keep pasted NDA briefs strictly in RAM without localStorage persistence"
              className={`rounded-md cursor-pointer text-xs ${
                zeroTrace
                  ? "border-[#22C55E] bg-[#22C55E]/15 text-[#86EFAC]"
                  : "border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10"
              }`}
            >
              <EyeOff className="w-3.5 h-3.5 mr-1.5" />
              {zeroTrace ? "Zero-Trace ON" : "Zero-Trace"}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearSession}
              className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Clear Session
            </Button>
          </div>
        </div>

        {fileError && (
          <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            {fileError}
          </div>
        )}
        {analysis?.piiWarnings && analysis.piiWarnings.length > 0 && (
          <div className="rounded-md border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FDE68A] flex items-center justify-between gap-2">
            <span>
              Privacy notice: {analysis.piiWarnings.join(" & ")} in pasted request.
              {analysis.detectedLanguage && analysis.detectedLanguage !== "en"
                ? ` · Detected language: ${languageName[analysis.detectedLanguage]}`
                : ""}
            </span>
            {!zeroTrace && (
              <button
                type="button"
                onClick={() => setZeroTrace(true)}
                className="underline font-semibold cursor-pointer shrink-0"
              >
                Enable Zero-Trace
              </button>
            )}
          </div>
        )}
        {projectSavedMsg && (
          <div className="rounded-md border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2 text-xs text-[#22C55E] flex items-center justify-between">
            <span>Saved audited brief to project!</span>
            <Link href={`/app/projects/${projectSavedMsg}`} className="underline font-semibold">
              Open Project Workspace →
            </Link>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9C9281] mr-1">
            SAMPLE:
          </span>
          <select
            value=""
            onChange={(e) => {
              const found = SAMPLE_REQUESTS.find((s) => s.id === e.target.value);
              if (found) handleLoadSample(found.text);
            }}
            className="h-8 rounded-md border border-[#D8CBB3]/20 bg-[#1E1E1C] px-2.5 text-xs text-[#EFE7D8] max-w-[260px]"
            aria-label="Load sample client request"
          >
            <option value="">Choose a sample request ({SAMPLE_REQUESTS.length})...</option>
            {SAMPLE_REQUESTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.channel}: {s.title}
              </option>
            ))}
          </select>
          {SAMPLE_REQUESTS.slice(0, 3).map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleLoadSample(sample.text)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                rawText === sample.text
                  ? "border-[#D8CBB3] bg-[#D8CBB3] text-[#1E1E1C]"
                  : "border-[#D8CBB3]/14 bg-[#1E1E1C] text-[#9C9281] hover:text-[#EFE7D8] hover:border-[#2F6BFF]"
              }`}
              title={sample.description}
            >
              {sample.title}
            </button>
          ))}
        </div>
      </div>

      {/* Live "Scope Freeze" Readiness Meter + Verifier Activity Card */}
      {analysis && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 rounded-xl border border-[#D8CBB3]/14 bg-[#252522] p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9C9281]">
                    SCOPE FREEZE READINESS
                  </span>
                  <Badge variant="outline" className={`rounded-md ${readinessBadgeClass}`}>
                    {analysis.readiness.statusLabel} ({analysis.readiness.score}%)
                  </Badge>
                </div>
                <p className="text-xs text-[#9C9281]">
                  Updates live as you clarify &quot;To be confirmed&quot; fields inline.
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs font-medium">
                <span className="inline-flex items-center gap-1 text-[#86EFAC]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
                  {analysis.readiness.confirmedCount} Confirmed
                </span>
                <span className="inline-flex items-center gap-1 text-[#FDE68A]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
                  {analysis.readiness.unclearCount} Unclear
                </span>
                <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                  <HelpCircle className="w-3.5 h-3.5 text-[#EF4444]" />
                  {analysis.readiness.missingCount} Missing
                </span>
              </div>
            </div>

            <div className="mt-3 h-2 w-full rounded-full bg-[#161614] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${readinessColor}`}
                style={{ width: `${analysis.readiness.score}%` }}
              />
            </div>

            {targetProjectId && analysis.deliverables.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#D8CBB3]/10 pt-2.5">
                <span className="text-[11px] text-[#9C9281]">
                  {milestoneNotice ?? `${analysis.deliverables.length} verified deliverables ready to convert into billable milestones.`}
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    attachBriefToProject(targetProjectId, analysis, "BriefReady Import");
                    const added = importDeliverablesAsMilestones(targetProjectId);
                    setMilestoneNotice(
                      added > 0
                        ? `Created ${added} milestone(s) in project!`
                        : "Deliverables already synced as milestones."
                    );
                    setTimeout(() => setMilestoneNotice(null), 4000);
                  }}
                  className="h-7 rounded-md bg-[#2F6BFF] hover:bg-[#2458DC] px-3 text-[11px] font-semibold text-white cursor-pointer"
                >
                  <FolderPlus className="w-3 h-3 mr-1.5" />
                  Create Milestones &amp; Portal
                </Button>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-xl border border-[#D8CBB3]/14 bg-[#161614] text-[#D8CBB3] p-4 font-mono text-[11px] leading-relaxed flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#9C9281] text-[10px] uppercase tracking-[0.1em] mb-1.5">
              <span>VERIFIER LOG</span>
              <span className="text-[#22C55E]">● 0 BYTES SENT TO CLOUD</span>
            </div>
            <div className="space-y-1">
              <div>
                <span className="text-[#2F6BFF]">[SCAN]</span> ✓ Verified quotes:{" "}
                {analysis.readiness.verifiedQuotesCount}/{analysis.readiness.totalQuotesCount}
              </div>
              <div>
                <span className="text-[#F59E0B]">[FLAG]</span> ⚠ Vague terms flagged:{" "}
                {analysis.vagueFlags.length}
              </div>
              <div>
                <span className="text-[#22C55E]">[GUARD]</span> Quarantined claims blocked:{" "}
                {countQuarantinedItems(analysis.items)} · Top {analysis.questions.length}/5
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Split-Pane Workspace */}
      <div
        ref={workspaceGridRef}
        className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <QuoteTetherOverlay
          containerRef={workspaceGridRef}
          activeItemId={rightTab === "audit" && leftMode === "xray" ? effectiveActiveId : null}
        />
        {/* LEFT PANE: Original Request + Evidence X-Ray */}
        <div className="lg:col-span-5 rounded-xl border border-[#D8CBB3]/14 bg-[#252522] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9C9281]">
                SOURCE RECORD
              </span>
              {/\[\d{1,2}\/\d{1,2}\/\d{2,4},/.test(rawText) && (
                <button
                  type="button"
                  onClick={() => {
                    const stripped = stripWhatsAppTimestamps(rawText);
                    setRawText(stripped);
                    handleAnalyze(stripped, true);
                  }}
                  className="ml-2 rounded bg-[#2F6BFF]/15 px-2 py-0.5 text-[10px] text-[#7BA4FF] hover:bg-[#2F6BFF]/25 cursor-pointer"
                >
                  Strip WhatsApp Timestamps
                </button>
              )}
              <h2 className="text-base font-semibold text-[#EFE7D8]">
                Original Client Request
              </h2>
            </div>

            <div className="flex items-center gap-1 rounded-md border border-[#D8CBB3]/14 bg-[#161614] p-1 print:hidden">
              <button
                type="button"
                onClick={() => setLeftMode("xray")}
                disabled={!analysis}
                className={`inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                  leftMode === "xray" && analysis
                    ? "bg-[#2F6BFF] text-white"
                    : "text-[#9C9281] hover:text-[#EFE7D8]"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                X-Ray
              </button>
              <button
                type="button"
                onClick={() => setLeftMode("edit")}
                className={`inline-flex items-center gap-1 rounded px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                  leftMode === "edit" || !analysis
                    ? "bg-[#2F6BFF] text-white"
                    : "text-[#9C9281] hover:text-[#EFE7D8]"
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Text
              </button>
            </div>
          </div>

          <VoiceInputBar
            onTranscriptReady={(spokenText) => {
              const clipped = spokenText.slice(0, MAX_INPUT_CHARS);
              setRawText(clipped);
              handleAnalyze(clipped, true);
            }}
          />

          {leftMode === "xray" && analysis ? (
            <div className="space-y-3">
              <EvidenceXRay
                rawText={analysis.rawText}
                items={analysis.items}
                vagueFlags={analysis.vagueFlags}
                activeItemId={effectiveActiveId}
                onSelectItem={(id) => {
                  setActiveItemId(id);
                  setRightTab("audit");
                }}
                onHoverItem={setHoveredItemId}
              />
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9C9281] px-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]/30 border border-[#10B981]" />
                  Timeline
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F43F5E]/30 border border-[#F43F5E]" />
                  Budget
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#06B6D4]/30 border border-[#06B6D4]" />
                  Deliverables
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#A855F7]/30 border border-[#A855F7]" />
                  Constraints
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]/35 border border-[#F59E0B]" />
                  Unclear / Vague
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <Textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value.slice(0, MAX_INPUT_CHARS))}
                placeholder="Paste a raw client message here (e.g., 'Build a modern website quickly...')"
                className="min-h-[240px] bg-[#161614] border-[#D8CBB3]/18 text-sm text-[#EFE7D8] placeholder:text-[#9C9281] focus-visible:ring-[#2F6BFF]"
              />
              <div className="flex items-center justify-between text-xs text-[#9C9281]">
                <span className="font-mono text-[11px]">
                  {rawText.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
                </span>
                <Button
                  type="button"
                  onClick={() => handleAnalyze(rawText)}
                  disabled={!rawText.trim()}
                  className="rounded-md bg-[#2F6BFF] text-white hover:bg-[#2458DC] font-semibold cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 mr-1.5" />
                  Audit Request
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANE: Structured Review, Brief, Checklist, Reply */}
        <div className="lg:col-span-7 rounded-xl border border-[#D8CBB3]/14 bg-[#252522] p-4 sm:p-5 space-y-4">
          {!analysis ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-semibold text-[#EFE7D8]">
                Paste a client request on the left and click &quot;Audit Request&quot;.
              </p>
              <p className="text-xs text-[#9C9281]">
                Everything runs locally in your browser. No data leaves your device.
              </p>
            </div>
          ) : (
            <>
              {/* Underline Tabs */}
              <div className="flex flex-wrap items-center gap-5 border-b border-[#D8CBB3]/14 pb-2.5 print:hidden">
                {[
                  { id: "audit" as RightTab, label: `Detect & review (${analysis.items.length})`, icon: Eye },
                  { id: "brief" as RightTab, label: "Editable Brief", icon: Edit3 },
                  { id: "checklist" as RightTab, label: `Checklist (${analysis.deliverables.length})`, icon: ListChecks },
                  { id: "reply" as RightTab, label: `Questions & Reply (${analysis.questions.length})`, icon: Copy },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = rightTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setRightTab(t.id)}
                      className={`inline-flex items-center gap-1.5 pb-1.5 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
                        active
                          ? "border-[#2F6BFF] text-[#EFE7D8]"
                          : "border-transparent text-[#9C9281] hover:text-[#D8CBB3]"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? "text-[#2F6BFF]" : ""}`} />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: AUDIT BREAKDOWN (Factiverse-style Filter Tabs + Expandable Evidence) */}
              {rightTab === "audit" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 border-b border-[#D8CBB3]/12 pb-2.5">
                    {[
                      {
                        id: "all" as const,
                        label: "All Claims",
                        count: analysis.items.length,
                        badgeClass: "bg-[#2F6BFF]/20 text-[#7BA4FF]",
                      },
                      {
                        id: "confirmed" as const,
                        label: "Verified Evidence",
                        count: analysis.items.filter((i) => i.status === "confirmed").length,
                        badgeClass: "bg-[#22C55E]/20 text-[#86EFAC]",
                      },
                      {
                        id: "flagged" as const,
                        label: "Flagged / Unclear",
                        count: analysis.items.filter((i) => i.status !== "confirmed").length,
                        badgeClass: "bg-[#EF4444]/20 text-[#FCA5A5]",
                      },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAuditFilter(f.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          auditFilter === f.id
                            ? "bg-[#161614] text-[#EFE7D8] border border-[#2F6BFF]"
                            : "text-[#9C9281] hover:text-[#EFE7D8] border border-transparent"
                        }`}
                      >
                        <span>{f.label}</span>
                        <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${f.badgeClass}`}>
                          {f.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {analysis.items
                    .filter((item) =>
                      auditFilter === "all"
                        ? true
                        : auditFilter === "confirmed"
                          ? item.status === "confirmed"
                          : item.status !== "confirmed"
                    )
                    .map((item) => {
                    const isSelected = activeItemId === item.id;
                    const statusStyle =
                      item.status === "confirmed"
                        ? "border-[#22C55E]/30 bg-[#22C55E]/5"
                        : item.status === "assumed"
                          ? "border-[#A855F7]/35 bg-[#A855F7]/5"
                          : item.status === "unclear"
                            ? "border-[#F59E0B]/30 bg-[#F59E0B]/5"
                            : "border-[#EF4444]/30 bg-[#EF4444]/5";

                    const statusBadge =
                      item.status === "confirmed"
                        ? "bg-[#22C55E]/15 text-[#86EFAC] border-[#22C55E]/40"
                        : item.status === "assumed"
                          ? "bg-[#A855F7]/15 text-[#D8B4FE] border-[#A855F7]/40"
                          : item.status === "unclear"
                            ? "bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/40"
                            : "bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/40";

                    return (
                      <div
                        key={item.id}
                        data-card-id={item.id}
                        onMouseEnter={() => setHoveredItemId(item.id)}
                        onMouseLeave={() => setHoveredItemId(null)}
                        onClick={() => {
                          setActiveItemId(item.id);
                          if (item.span?.verified) setLeftMode("xray");
                        }}
                        className={`rounded-lg border p-3.5 transition-all cursor-pointer ${statusStyle} ${
                          effectiveActiveId === item.id ? "ring-2 ring-[#2F6BFF]" : "hover:border-[#D8CBB3]/30"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={`rounded font-mono uppercase text-[10px] ${statusBadge}`}>
                              {item.status}
                            </Badge>
                            <span className="text-sm font-semibold text-[#EFE7D8]">
                              {item.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#9C9281]">
                              {item.risk} risk
                            </span>
                            {item.status === "assumed" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAcceptAssumption(item.id);
                                }}
                                className="rounded border border-[#A855F7]/40 bg-[#A855F7]/15 px-2 py-0.5 text-[10px] font-semibold text-[#D8B4FE] hover:bg-[#A855F7]/25 cursor-pointer"
                              >
                                Tick to Confirm
                              </button>
                            )}
                            {item.status !== "confirmed" && item.status !== "assumed" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleResolveAuditItem(item.id);
                                }}
                                className="rounded border border-[#22C55E]/40 bg-[#22C55E]/10 px-2 py-0.5 text-[10px] font-semibold text-[#86EFAC] hover:bg-[#22C55E]/20 cursor-pointer"
                              >
                                {item.status === "unclear" ? "Accept Wording" : "Mark Resolved"}
                              </button>
                            )}
                          </div>
                        </div>

                        <p className="mt-1.5 text-sm text-[#D8CBB3]">{item.detail}</p>

                        {item.quote && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedEvidenceIds((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }));
                              }}
                              className="inline-flex items-center gap-1.5 rounded border border-[#D8CBB3]/14 bg-[#161614] px-2 py-1 text-[11px] text-[#D8CBB3] hover:border-[#2F6BFF]/60 cursor-pointer"
                            >
                              <span
                                className={`rounded px-1.5 py-0.2 font-mono text-[10px] ${
                                  item.span?.verified
                                    ? "bg-[#22C55E]/20 text-[#86EFAC]"
                                    : "bg-[#EF4444]/20 text-[#FCA5A5]"
                                }`}
                              >
                                {item.span?.verified ? "1 Supporting" : "1 Flagged"}
                              </span>
                              <span>{expandedEvidenceIds[item.id] ? "▾ Hide evidence" : "▸ View evidence"}</span>
                            </button>

                            {expandedEvidenceIds[item.id] && (
                              <div className="mt-2 rounded-md border border-[#D8CBB3]/14 bg-[#161614] p-2.5 text-xs space-y-1">
                                <div className="flex items-center justify-between text-[10px] font-mono text-[#9C9281]">
                                  <span>
                                    {item.span?.verified
                                      ? `LAYER 3 VERIFIED · CHARS [${item.span.start}..${item.span.end}]`
                                      : "UNGROUNDED / FLAGGED"}
                                  </span>
                                  <span>On-Device Source</span>
                                </div>
                                <p className="text-[#EFE7D8]">&quot;{item.quote}&quot;</p>
                              </div>
                            )}
                          </div>
                        )}

                        {item.reason && (
                          <p className="mt-1.5 text-xs text-[#FDE68A]">
                            {item.reason}
                          </p>
                        )}

                        {(item.status === "missing" || item.status === "unclear") &&
                          GUIDED_DEFAULTS[item.category] && (
                            <div
                              className="mt-2.5 flex flex-wrap items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="font-mono text-[9px] uppercase text-[#9C9281]">
                                Guided Defaults:
                              </span>
                              {GUIDED_DEFAULTS[item.category]!.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() =>
                                    handleApplyGuidedDefault(item.id, item.category, preset)
                                  }
                                  className="rounded border border-[#A855F7]/30 bg-[#161614] px-2 py-0.5 text-[10px] text-[#D8B4FE] hover:border-[#A855F7] cursor-pointer text-left"
                                >
                                  + {preset}
                                </button>
                              ))}
                            </div>
                          )}
                      </div>
                    );
                  })}
                  </div>
                </div>
              )}

              {/* TAB 2: EDITABLE STRUCTURED BRIEF */}
              {rightTab === "brief" && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#9C9281]">
                      Unstated fields are locked to{" "}
                      <strong className="text-[#FDE68A]">{TBC}</strong>. Edit inline as you clarify with the client.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        toggleSpeak(
                          "brief",
                          `Project Goal: ${analysis.brief.projectGoal}. Deliverables: ${analysis.brief.deliverablesSummary}. Timeline: ${analysis.brief.timelineDeadline}. Budget: ${analysis.brief.budgetConstraints}.`
                        )
                      }
                      className="h-7 rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 text-xs cursor-pointer"
                    >
                      {speakingKey === "brief" ? (
                        <>
                          <Square className="w-3 h-3 mr-1.5 fill-current text-[#EF4444]" />
                          Stop
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 mr-1.5 text-[#2F6BFF]" />
                          Listen
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {BRIEF_FIELD_LABELS.map(({ key, label }) => {
                      const val = analysis.brief[key];
                      const isTbc = val.trim().toLowerCase() === TBC.toLowerCase();
                      return (
                        <div key={key} className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-[#D8CBB3]">
                              {label}
                            </label>
                            {isTbc ? (
                              <span className="font-mono text-[10px] uppercase text-[#FDE68A]">
                                {TBC}
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] uppercase text-[#86EFAC]">
                                Confirmed
                              </span>
                            )}
                          </div>
                          <Input
                            value={val}
                            onChange={(e) => handleBriefFieldChange(key, e.target.value)}
                            className={`bg-[#161614] text-sm ${
                              isTbc
                                ? "border-[#F59E0B]/45 text-[#FDE68A]"
                                : "border-[#22C55E]/45 text-[#EFE7D8]"
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Branding & Project Type Specs Card */}
                  <div className="rounded-lg border border-[#D8CBB3]/14 bg-[#161614] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9C9281]">
                        BRANDING &amp; PROJECT TYPE SPECS
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            "brand",
                            `Typography: ${brandHeadingFont}\nColors: ${brandColors.join(", ")}\nButton Style: ${brandButtonStyle}\nTags: ${projectTypeTags.join(", ")}`
                          )
                        }
                        className="text-[11px] text-[#7BA4FF] hover:underline cursor-pointer"
                      >
                        {copiedKey === "brand" ? "Copied Specs!" : "Copy Brand Specs"}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="space-y-1">
                        <span className="text-[11px] text-[#9C9281]">Typography</span>
                        <Input
                          value={brandHeadingFont}
                          onChange={(e) => setBrandHeadingFont(e.target.value)}
                          className="h-8 bg-[#1E1E1C] border-[#D8CBB3]/16 text-xs text-[#EFE7D8]"
                        />
                      </div>

                      <div className="space-y-1">
                        <span className="text-[11px] text-[#9C9281]">Palette Swatches</span>
                        <div className="flex items-center gap-1.5 h-8">
                          {brandColors.map((hex, idx) => (
                            <input
                              key={idx}
                              type="color"
                              value={hex}
                              onChange={(e) =>
                                setBrandColors((prev) =>
                                  prev.map((c, i) => (i === idx ? e.target.value : c))
                                )
                              }
                              title={hex}
                              className="h-7 w-7 rounded border border-[#D8CBB3]/25 bg-transparent cursor-pointer"
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[11px] text-[#9C9281]">Button Styling</span>
                        <div className="flex items-center gap-1 h-8">
                          {(["rounded", "pill", "sharp"] as const).map((style) => (
                            <button
                              key={style}
                              type="button"
                              onClick={() => setBrandButtonStyle(style)}
                              className={`px-2 py-1 text-[10px] capitalize border cursor-pointer ${
                                style === "pill"
                                  ? "rounded-full"
                                  : style === "sharp"
                                    ? "rounded-none"
                                    : "rounded-md"
                              } ${
                                brandButtonStyle === style
                                  ? "border-[#2F6BFF] bg-[#2F6BFF]/20 text-[#EFE7D8]"
                                  : "border-[#D8CBB3]/18 text-[#9C9281]"
                              }`}
                            >
                              {style}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#D8CBB3]/10">
                      <span className="font-mono text-[9px] uppercase text-[#9C9281] mr-1">
                        Scope Tags:
                      </span>
                      {["Web App", "SaaS", "Dashboard", "E-Commerce", "Mobile App", "Landing Page"].map(
                        (tag) => {
                          const active = projectTypeTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setProjectTypeTags((prev) =>
                                  prev.includes(tag)
                                    ? prev.filter((t) => t !== tag)
                                    : [...prev, tag]
                                )
                              }
                              className={`rounded-md px-2 py-0.5 text-[11px] border transition-colors cursor-pointer ${
                                active
                                  ? "border-[#2F6BFF] bg-[#2F6BFF]/15 text-[#EFE7D8]"
                                  : "border-[#D8CBB3]/14 bg-[#1E1E1C] text-[#9C9281] hover:text-[#EFE7D8]"
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: CONFIRMED-ONLY DELIVERABLES CHECKLIST */}
              {rightTab === "checklist" && (
                <div className="space-y-4">
                  <p className="text-xs text-[#9C9281]">
                    Only items backed by verified verbatim quotes appear here automatically. Unclear or invented items are excluded.
                  </p>

                  {analysis.deliverables.length === 0 ? (
                    <div className="rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-4 text-xs text-[#FDE68A]">
                      No confirmed deliverables were explicitly stated in this request. Send the clarifying questions first before locking a checklist.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {analysis.deliverables.map((deliv) => (
                        <div
                          key={deliv.id}
                          className="flex items-start gap-2.5 rounded-lg border border-[#D8CBB3]/14 bg-[#161614] p-3"
                        >
                          <input
                            type="checkbox"
                            checked={deliv.checked}
                            onChange={() => handleToggleDeliverable(deliv.id)}
                            className="mt-1.5 h-4 w-4 rounded border-[#D8CBB3]/30 accent-[#2F6BFF] cursor-pointer"
                          />
                          <div className="flex-1 space-y-1">
                            <Input
                              value={deliv.text}
                              onChange={(e) =>
                                handleEditDeliverable(deliv.id, e.target.value)
                              }
                              className={`h-8 bg-[#1E1E1C] border-[#D8CBB3]/14 text-sm ${
                                deliv.checked ? "line-through text-[#9C9281]" : "text-[#EFE7D8]"
                              }`}
                            />
                            <p className="text-[11px] text-[#9C9281]">
                              Source quote: &quot;{deliv.quote}&quot;
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDeliverable(deliv.id)}
                            className="p-1.5 text-[#9C9281] hover:text-[#EF4444] cursor-pointer"
                            title="Remove deliverable"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      value={newDeliverable}
                      onChange={(e) => setNewDeliverable(e.target.value)}
                      placeholder="Add confirmed deliverable manually..."
                      className="bg-[#161614] border-[#D8CBB3]/18 text-sm text-[#EFE7D8]"
                      onKeyDown={(e) => e.key === "Enter" && handleAddDeliverable()}
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddDeliverable}
                      className="rounded-md bg-[#D8CBB3] text-[#1E1E1C] hover:bg-[#EFE7D8] cursor-pointer"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  </div>
                </div>
              )}

              {/* TAB 4: PRIORITIZED QUESTIONS & CLIENT REPLY EXPORT */}
              {rightTab === "reply" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9C9281]">
                      RISK-WEIGHTED TOP QUESTIONS (MAX 5)
                    </h3>

                    {analysis.questions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="flex items-start gap-2 rounded-lg border border-[#D8CBB3]/14 bg-[#161614] p-2.5"
                      >
                        <span className="mt-1.5 font-mono text-xs font-bold text-[#2F6BFF] w-5 text-center">
                          {idx + 1}.
                        </span>
                        <div className="flex-1 space-y-1">
                          <Input
                            value={q.question}
                            onChange={(e) => handleEditQuestion(q.id, e.target.value)}
                            className="h-8 bg-[#1E1E1C] border-[#D8CBB3]/14 text-sm text-[#EFE7D8]"
                          />
                          <div className="flex items-center gap-2 text-[11px] text-[#9C9281]">
                            <span className="font-mono uppercase font-semibold text-[#FDE68A]">
                              {q.risk} risk
                            </span>
                            <span>·</span>
                            <span>{q.reason}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestion(q.id)}
                          className="p-1.5 text-[#9C9281] hover:text-[#EF4444] cursor-pointer"
                          title="Remove question"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}

                    <div className="flex items-center gap-2">
                      <Input
                        value={newQuestion}
                        onChange={(e) => setNewQuestion(e.target.value)}
                        placeholder="Add a custom clarifying question..."
                        className="bg-[#161614] border-[#D8CBB3]/18 text-sm text-[#EFE7D8]"
                        onKeyDown={(e) => e.key === "Enter" && handleAddQuestion()}
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddQuestion}
                        className="rounded-md bg-[#D8CBB3] text-[#1E1E1C] hover:bg-[#EFE7D8] cursor-pointer"
                      >
                        <Plus className="w-4 h-4 mr-1" />
                        Add
                      </Button>
                    </div>
                  </div>

                  {/* Tone Toggle & Copy/Export */}
                  <div className="rounded-lg border border-[#D8CBB3]/14 bg-[#161614] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#D8CBB3]">
                        CLIENT REPLY PREVIEW (4 VOICE PROFILES)
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleSpeak("reply", clientReplyPreview)}
                          className="h-7 rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 text-xs cursor-pointer"
                        >
                          {speakingKey === "reply" ? (
                            <>
                              <Square className="w-3 h-3 mr-1 fill-current text-[#EF4444]" />
                              Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5 mr-1 text-[#2F6BFF]" />
                              Listen
                            </>
                          )}
                        </Button>
                        <select
                          value={replyLang}
                          onChange={(e) => setReplyLang(e.target.value as ClientLanguage)}
                          className="h-7 rounded-md border border-[#D8CBB3]/25 bg-[#1E1E1C] px-2 text-xs text-[#EFE7D8]"
                          aria-label="Reply language"
                        >
                          <option value="en">English</option>
                          <option value="hinglish">Hinglish</option>
                          <option value="hi">Hindi (हिन्दी)</option>
                          <option value="ml">Malayalam (മലയാളം)</option>
                          <option value="ta">Tamil (தமிழ்)</option>
                        </select>
                        <div className="flex items-center gap-1 rounded-md border border-[#D8CBB3]/14 bg-[#1E1E1C] p-1">
                          {(["casual", "professional", "executive", "custom"] as ReplyTone[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setTone(t)}
                              className={`rounded px-2.5 py-0.5 text-xs font-medium capitalize cursor-pointer ${
                                tone === t
                                  ? "bg-[#2F6BFF] text-white"
                                  : "text-[#9C9281] hover:text-[#EFE7D8]"
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {tone === "custom" && (
                      <Textarea
                        value={customToneSample}
                        onChange={(e) => setCustomToneSample(e.target.value)}
                        placeholder="Paste a short sample of your writing style (e.g., 'Hey Alex, quick sanity check on two items before I lock the quote:')"
                        className="min-h-[64px] bg-[#1E1E1C] border-[#D8CBB3]/18 text-xs text-[#EFE7D8]"
                      />
                    )}

                    <pre className="whitespace-pre-wrap text-xs text-[#EFE7D8] font-sans leading-relaxed bg-[#1E1E1C] rounded-md p-3 border border-[#D8CBB3]/12">
                      {clientReplyPreview}
                    </pre>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => copyText("reply", clientReplyPreview)}
                        className="rounded-md bg-[#2F6BFF] text-white hover:bg-[#2458DC] font-semibold cursor-pointer"
                      >
                        {copiedKey === "reply" ? (
                          <>
                            <ClipboardCheck className="w-3.5 h-3.5 mr-1.5" />
                            Copied Reply!
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 mr-1.5" />
                            Copy Client Reply
                          </>
                        )}
                      </Button>

                      <select
                        value={exportTarget}
                        onChange={(e) => setExportTarget(e.target.value as ExportTarget)}
                        className="h-8 rounded-md border border-[#D8CBB3]/25 bg-[#1E1E1C] px-2 text-xs text-[#EFE7D8]"
                      >
                        <option value="markdown">Markdown (.md)</option>
                        <option value="notion">Notion</option>
                        <option value="jira">Jira Wiki</option>
                        <option value="trello">Trello Checklist</option>
                      </select>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => copyText("md", formatBriefForTarget(analysis, exportTarget))}
                        className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer"
                      >
                        {copiedKey === "md" ? (
                          <>
                            <ClipboardCheck className="w-3.5 h-3.5 mr-1.5" />
                            Copied {exportTarget}!
                          </>
                        ) : (
                          <>
                            <FileDown className="w-3.5 h-3.5 mr-1.5" />
                            Copy {exportTarget === "markdown" ? "Markdown" : exportTarget.toUpperCase()}
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          downloadTextFile(
                            `safegig-brief-${exportTarget}.md`,
                            formatBriefForTarget(analysis, exportTarget),
                            "text/markdown;charset=utf-8"
                          )
                        }
                        className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5 mr-1.5" />
                        Download .md
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          analysis.readiness.unclearCount > 0 ||
                          analysis.readiness.missingCount > 0 ||
                          (analysis.readiness.assumedCount ?? 0) > 0
                        }
                        title={
                          analysis.readiness.unclearCount > 0 ||
                          analysis.readiness.missingCount > 0 ||
                          (analysis.readiness.assumedCount ?? 0) > 0
                            ? "Resolve all unclear/missing/assumed items to unlock final A4 Sign-Off PDF"
                            : "Open A4 Client Sign-Off PDF"
                        }
                        onClick={() => openA4SignOffPrint(analysis)}
                        className="rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 cursor-pointer disabled:opacity-45"
                      >
                        <Printer className="w-3.5 h-3.5 mr-1.5" />
                        {analysis.readiness.unclearCount > 0 ||
                        analysis.readiness.missingCount > 0 ||
                        (analysis.readiness.assumedCount ?? 0) > 0
                          ? "Sign-Off Locked"
                          : "A4 Sign-Off PDF"}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Versions & Side-by-Side Diff Modal */}
      {versionsOpen && analysis && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-xl border border-[#D8CBB3]/20 bg-[#161614] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#EFE7D8]">
                Brief Version History &amp; Diff ({versions.length})
              </h3>
              <button
                type="button"
                onClick={() => setVersionsOpen(false)}
                className="text-[#9C9281] hover:text-[#EFE7D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {versions.length > 1 && (
              <div className="rounded-lg border border-[#D8CBB3]/14 bg-[#1E1E1C] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono text-[10px] uppercase text-[#9C9281]">
                    COMPARE LATEST (v{versions[0].number}) AGAINST:
                  </span>
                  <select
                    value={compareVersionId || versions[1].id}
                    onChange={(e) => setCompareVersionId(e.target.value)}
                    className="h-8 rounded-md border border-[#D8CBB3]/20 bg-[#161614] px-2 text-xs text-[#EFE7D8]"
                  >
                    {versions.slice(1).map((v) => (
                      <option key={v.id} value={v.id}>
                        v{v.number} — {CAUSE_LABEL[v.cause]} ({new Date(v.at).toLocaleTimeString()})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-1.5 text-xs">
                  {compareBriefVersions(
                    (versions.find((v) => v.id === compareVersionId) ?? versions[1]).analysis,
                    versions[0].analysis
                  )
                    .filter((r) => r.changed)
                    .map((row) => (
                      <div
                        key={row.field}
                        className="rounded border border-[#D8CBB3]/12 bg-[#161614] p-2 flex flex-col gap-0.5"
                      >
                        <span className="font-semibold text-[#EFE7D8]">{row.label}</span>
                        <span className="text-[#FCA5A5]">− {row.before}</span>
                        <span className="text-[#86EFAC]">+ {row.after}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="rounded-lg border border-[#D8CBB3]/14 bg-[#1E1E1C] p-3 flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs">
                    <div className="font-semibold text-[#EFE7D8]">
                      v{ver.number} · {CAUSE_LABEL[ver.cause]} · {ver.analysis.readiness.score}% Ready
                    </div>
                    <div className="text-[11px] text-[#9C9281]">
                      {new Date(ver.at).toLocaleString()} — {ver.changes[0]}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleRestoreVersion(ver)}
                    className="h-7 rounded-md border-[#D8CBB3]/25 bg-transparent text-[#D8CBB3] hover:bg-[#D8CBB3]/10 text-xs cursor-pointer"
                  >
                    Restore
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Contrast Modal: Raw AI vs BriefReady */}
      {contrastOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-xl border border-[#D8CBB3]/20 bg-[#161614] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#EFE7D8]">
                Why Not Just Ask a Generic AI Chat?
              </h3>
              <button
                type="button"
                onClick={() => setContrastOpen(false)}
                className="text-[#9C9281] hover:text-[#EFE7D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#9C9281]">
              Input tested: <code className="text-[#EFE7D8]">&quot;Build a modern website quickly&quot;</code>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4 space-y-2">
                <p className="font-mono text-[10px] uppercase text-red-400">
                  Generic Cloud Chatbot (Hallucinates Scope)
                </p>
                <p className="text-[#D8CBB3]">
                  &quot;Here is your 6-page website plan (Home, About, Services, Blog, Pricing, Contact)
                  built in React, delivered in 2 weeks for $1,500 with 3 revision rounds...&quot;
                </p>
                <p className="text-[11px] text-red-400">
                  ✗ Invents page counts, timeline, and budget · Sends NDA text to cloud
                </p>
              </div>
              <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/5 p-4 space-y-2">
                <p className="font-mono text-[10px] uppercase text-[#22C55E]">
                  BriefReady (Zero-Assumption Guard)
                </p>
                <p className="text-[#D8CBB3]">
                  • Deliverables: <strong>To be confirmed</strong>
                  <br />• Timeline: <strong>To be confirmed</strong> (&quot;quickly&quot; flagged High Risk)
                  <br />• Budget: <strong>To be confirmed</strong>
                </p>
                <p className="text-[11px] text-[#22C55E]">
                  ✓ 0 bytes sent to cloud · Caps clarifying questions at Top 5
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Append Client Reply Modal */}
      {replyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleMergeClientReply}
            className="w-full max-w-lg rounded-xl border border-[#D8CBB3]/20 bg-[#161614] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#EFE7D8]">
                Append Client Follow-Up Reply (Preserves Edits)
              </h3>
              <button
                type="button"
                onClick={() => setReplyModalOpen(false)}
                className="text-[#9C9281] hover:text-[#EFE7D8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#9C9281]">
              Paste the client&apos;s WhatsApp or email reply. Confirmed details will fill &quot;To be
              confirmed&quot; fields without overwriting your manual edits.
            </p>
            <textarea
              rows={4}
              required
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="e.g. Fixed budget of $2,400 and deadline is June 30, 2026. We will provide all copy."
              className="w-full rounded-md border border-[#D8CBB3]/20 bg-[#1E1E1C] p-3 text-xs text-[#EFE7D8]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyModalOpen(false)}
                className="h-9 px-4 rounded-md border border-[#D8CBB3]/20 text-xs text-[#D8CBB3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-md bg-[#2F6BFF] text-xs font-semibold text-white cursor-pointer"
              >
                Merge Reply into Brief
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
