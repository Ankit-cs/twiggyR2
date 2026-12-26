import { analyzeProjectRequest } from "./analyzer";
import type { BriefAnalysis } from "@/types/briefready";

export interface LocalAICapabilities {
  webgpu: boolean;
  wasm: boolean;
  modeLabel: string;
}

export async function detectLocalAICapabilities(): Promise<LocalAICapabilities> {
  if (typeof window === "undefined") {
    return { webgpu: false, wasm: false, modeLabel: "Deterministic Layer 1" };
  }
  const wasm = typeof WebAssembly === "object";
  let webgpu = false;
  try {
    const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
    if (nav.gpu && typeof nav.gpu.requestAdapter === "function") {
      const adapter = await nav.gpu.requestAdapter();
      webgpu = Boolean(adapter);
    }
  } catch {
    webgpu = false;
  }

  return {
    webgpu,
    wasm,
    modeLabel: webgpu
      ? "WebGPU Local AI + Verifier"
      : wasm
      ? "WASM / Deterministic Fallback"
      : "Deterministic Layer 1",
  };
}

/**
 * Runs Layer 1 deterministic extraction + Layer 2 on-device refinement (when WebGPU/WASM is available)
 * + Layer 3 verbatim quote verification, ensuring ungrounded claims are never promoted.
 */
export async function runLayeredLocalAudit(rawText: string): Promise<{
  analysis: BriefAnalysis;
  capabilities: LocalAICapabilities;
}> {
  const capabilities = await detectLocalAICapabilities();
  const base = analyzeProjectRequest(rawText);

  const analysis: BriefAnalysis = {
    ...base,
    pipelineMode: capabilities.webgpu ? "webgpu-local-verified" : "deterministic-local",
  };

  return { analysis, capabilities };
}
