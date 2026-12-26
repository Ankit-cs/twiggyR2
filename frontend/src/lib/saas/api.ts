import { publicApiBaseUrl } from "@/lib/config";
import { SAAS_STORAGE_KEY } from "@/lib/saas/store";
import type {
  ClientRecord,
  InvoiceRecord,
  ProjectMessage,
  ProjectRecord,
  SaaSState,
  TeamMember,
} from "@/types/saas";

function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SAAS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaaSState;
    return parsed.session?.token ?? null;
  } catch {
    return null;
  }
}

async function safeFetch(path: string, options?: RequestInit): Promise<Response | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const token = getAuthToken();
    const res = await fetch(`${publicApiBaseUrl}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options?.headers ?? {}),
      },
    });
    clearTimeout(timer);
    return res;
  } catch {
    return null;
  }
}

export function getOAuthStartUrl(provider: "google" | "github"): string {
  return `${publicApiBaseUrl}/auth/oauth/${provider}`;
}

export async function checkGoBackendHealth(): Promise<{
  online: boolean;
  postgresEnabled?: boolean;
  emailConfigured?: boolean;
}> {
  const res = await safeFetch("/health");
  if (!res?.ok) return { online: false };
  try {
    const data = (await res.json()) as {
      postgresEnabled?: boolean;
      emailConfigured?: boolean;
    };
    return {
      online: true,
      postgresEnabled: data.postgresEnabled,
      emailConfigured: data.emailConfigured,
    };
  } catch {
    return { online: true };
  }
}

export async function loginWithGoBackend(payload: {
  email: string;
  name: string;
  role: string;
}): Promise<{ token?: string } | null> {
  const res = await safeFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res?.ok) return null;
  return (await res.json()) as { token?: string };
}

export async function syncClientToBackend(client: ClientRecord): Promise<void> {
  await safeFetch(`/clients/${client.id}`, {
    method: "PUT",
    body: JSON.stringify(client),
  });
}

export async function deleteClientFromBackend(id: string): Promise<void> {
  await safeFetch(`/clients/${id}`, { method: "DELETE" });
}

export async function syncProjectToBackend(project: ProjectRecord): Promise<void> {
  await safeFetch(`/projects/${project.id}`, {
    method: "PUT",
    body: JSON.stringify(project),
  });
}

export async function deleteProjectFromBackend(id: string): Promise<void> {
  await safeFetch(`/projects/${id}`, { method: "DELETE" });
}

export async function postProjectMessageToBackend(
  projectId: string,
  msg: ProjectMessage
): Promise<void> {
  await safeFetch(`/projects/${projectId}/messages`, {
    method: "POST",
    body: JSON.stringify(msg),
  });
}

export function subscribeProjectMessagesSSE(
  projectId: string,
  onMessage: (msg: ProjectMessage) => void
): () => void {
  if (typeof window === "undefined" || typeof EventSource === "undefined") {
    return () => {};
  }
  try {
    const es = new EventSource(`${publicApiBaseUrl}/projects/${projectId}/messages/stream`);
    es.addEventListener("message", (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as ProjectMessage;
        onMessage(parsed);
      } catch {
        // ignore malformed event
      }
    });
    return () => es.close();
  } catch {
    return () => {};
  }
}

export async function sharePortalEmailViaBackend(payload: {
  projectId: string;
  toEmail: string;
  portalUrl: string;
  title: string;
}): Promise<{ sent: boolean; delivery?: string }> {
  const res = await safeFetch(`/projects/${payload.projectId}/share-email`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res?.ok) return { sent: false };
  return (await res.json()) as { sent: boolean; delivery?: string };
}

export async function syncInvoiceToBackend(invoice: InvoiceRecord): Promise<void> {
  await safeFetch(`/invoices/${invoice.id}`, {
    method: "PUT",
    body: JSON.stringify(invoice),
  });
}

export async function syncTeamMemberToBackend(member: TeamMember): Promise<void> {
  await safeFetch("/team", {
    method: "POST",
    body: JSON.stringify(member),
  });
}

export async function deleteTeamMemberFromBackend(id: string): Promise<void> {
  await safeFetch(`/team/${id}`, { method: "DELETE" });
}
