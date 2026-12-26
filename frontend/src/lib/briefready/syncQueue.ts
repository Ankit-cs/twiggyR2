import type { BriefAnalysis } from "@/types/briefready";
import { saveBriefToBackend } from "./api";

const QUEUE_KEY = "safegig_brief_sync_queue_v1";

export function loadSyncQueue(): BriefAnalysis[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BriefAnalysis[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueBriefSync(analysis: BriefAnalysis): number {
  if (typeof window === "undefined") return 0;
  const existing = loadSyncQueue().filter((b) => b.id !== analysis.id);
  const next = [analysis, ...existing].slice(0, 20);
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next.length;
}

export async function flushBriefSyncQueue(): Promise<{
  flushed: number;
  remaining: number;
}> {
  if (typeof window === "undefined") return { flushed: 0, remaining: 0 };
  const queue = loadSyncQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  const failed: BriefAnalysis[] = [];
  let flushed = 0;

  for (const item of queue) {
    const res = await saveBriefToBackend(item);
    if (res.ok) {
      flushed++;
    } else {
      failed.push(item);
    }
  }

  try {
    if (failed.length === 0) {
      localStorage.removeItem(QUEUE_KEY);
    } else {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(failed));
    }
  } catch {
    // Ignore
  }

  return { flushed, remaining: failed.length };
}
