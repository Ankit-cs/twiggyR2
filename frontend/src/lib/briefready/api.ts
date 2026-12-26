import { publicApiBaseUrl } from "@/lib/config";
import { BriefAnalysis } from "@/types/briefready";

export async function saveBriefToBackend(
  analysis: BriefAnalysis
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${publicApiBaseUrl}/briefs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(analysis),
    });
    if (!res.ok) {
      return { ok: false, error: `Backend returned ${res.status}` };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Go backend not reachable (running 100% on-device).",
    };
  }
}
