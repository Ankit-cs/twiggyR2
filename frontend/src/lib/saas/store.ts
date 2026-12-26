import { analyzeProjectRequest } from "@/lib/briefready/analyzer";
import { SAMPLE_REQUESTS } from "@/lib/briefready/samples";
import type { SaaSState } from "@/types/saas";

export const SAAS_STORAGE_KEY = "safegig_saas_state_v1";

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function createSeedState(): SaaSState {
  const sample0 = analyzeProjectRequest(SAMPLE_REQUESTS[0].text);
  const sample1 = analyzeProjectRequest(SAMPLE_REQUESTS[1].text);
  const now = new Date().toISOString();

  return {
    session: {
      id: "usr_owner",
      name: "Ankit Sharma",
      email: "ankit@safegig.studio",
      role: "freelancer",
      loggedInAt: now,
    },
    clients: [
      {
        id: "cli_1",
        name: "Rohan Mehta",
        company: "Veridian Legal Advisory",
        email: "rohan@veridianlegal.in",
        phone: "+91 98201 44120",
        status: "active",
        tags: ["Website", "Fixed-Scope", "High-Trust"],
        notes: "Prefers WhatsApp summaries before formal SOW emails. Needs strict deadline tracking.",
        createdAt: now,
      },
      {
        id: "cli_2",
        name: "Elena Vance",
        company: "Kinetix SaaS",
        email: "elena@kinetix.io",
        phone: "+1 (415) 890-2214",
        status: "retainer",
        tags: ["Product UI", "Retainer", "Next.js"],
        notes: "Monthly design + frontend engineering retainer. Fast reviewer on portal links.",
        createdAt: now,
      },
      {
        id: "cli_3",
        name: "Marcus Chen",
        company: "Northstar Logistics",
        email: "marcus@northstar.co",
        phone: "+1 (646) 310-9910",
        status: "lead",
        tags: ["Dashboard", "Needs Clarification"],
        notes: "Sent vague WhatsApp brief; waiting on page count and ERP API docs.",
        createdAt: now,
      },
    ],
    projects: [
      {
        id: "prj_1",
        clientId: "cli_1",
        title: "Veridian Legal — Marketing & Intake Site",
        stage: "clarifications_sent",
        budget: 2400,
        currency: "USD",
        deadline: "2026-12-28",
        portalToken: "veridian-intake-2026",
        brief: sample0,
        briefVersions: [
          {
            id: "bv_1",
            label: "v1.0 — Initial WhatsApp Audit",
            savedAt: now,
            readinessScore: sample0.readiness.score,
            analysis: sample0,
          },
        ],
        milestones: [
          {
            id: "ms_1",
            title: "Scope Freeze & Sitemap Sign-Off",
            dueDate: "2026-12-16",
            amount: 800,
            status: "submitted",
            clientApproved: false,
          },
          {
            id: "ms_2",
            title: "Responsive Pages & Contact Flow",
            dueDate: "2026-12-22",
            amount: 1000,
            status: "pending",
            clientApproved: false,
          },
          {
            id: "ms_3",
            title: "QA, SEO & Production Launch",
            dueDate: "2026-12-28",
            amount: 600,
            status: "pending",
            clientApproved: false,
          },
        ],
        changeOrders: [],
        timeEntries: [
          {
            id: "te_1",
            description: "Initial requirement audit & Evidence X-Ray review",
            hours: 2.5,
            hourlyRate: 85,
            date: "2026-12-12",
            billable: true,
          },
        ],
        activity: [
          {
            id: "act_1",
            actor: "System",
            message: "Audited raw client message and generated Top-5 clarification questions.",
            kind: "system",
            createdAt: now,
          },
          {
            id: "act_2",
            actor: "Ankit Sharma",
            message: "Shared Client Clarification Portal link with Rohan Mehta.",
            kind: "note",
            createdAt: now,
          },
        ],
        clarifications: [],
        signature: {
          freelancerSignedBy: "Ankit Sharma",
          freelancerSignedAt: now,
        },
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "prj_2",
        clientId: "cli_2",
        title: "Kinetix SaaS — Onboarding & Billing Portal",
        stage: "active",
        budget: 4500,
        currency: "USD",
        deadline: "2027-01-10",
        portalToken: "kinetix-portal-2026",
        brief: sample1,
        briefVersions: [
          {
            id: "bv_2",
            label: "v1.0 — Scope Frozen SOW",
            savedAt: now,
            readinessScore: sample1.readiness.score,
            analysis: sample1,
          },
        ],
        milestones: [
          {
            id: "ms_4",
            title: "Wireframes & Design Tokens",
            dueDate: "2026-12-15",
            amount: 1500,
            status: "approved",
            clientApproved: true,
          },
          {
            id: "ms_5",
            title: "Interactive Dashboard & Stripe Hooks",
            dueDate: "2026-12-30",
            amount: 3000,
            status: "in_progress",
            clientApproved: false,
          },
        ],
        changeOrders: [
          {
            id: "co_1",
            title: "Add CSV Export + Audit Log Drawer",
            rawMessage: "Can we also add a CSV export button and an audit log drawer for admins before launch?",
            addedScope: "CSV export endpoint + Admin audit log drawer",
            vagueFlagsCount: 0,
            amountDelta: 650,
            daysDelta: 3,
            status: "approved",
            createdAt: now,
          },
        ],
        timeEntries: [
          {
            id: "te_2",
            description: "Design system & component architecture",
            hours: 12,
            hourlyRate: 95,
            date: "2026-12-11",
            billable: true,
          },
        ],
        activity: [
          {
            id: "act_3",
            actor: "Elena Vance",
            message: "Approved Milestone 1 (Wireframes & Design Tokens) and signed SOW.",
            kind: "client",
            createdAt: now,
          },
        ],
        clarifications: [],
        signature: {
          freelancerSignedBy: "Ankit Sharma",
          freelancerSignedAt: now,
          clientSignedBy: "Elena Vance",
          clientSignedAt: now,
        },
        createdAt: now,
        updatedAt: now,
      },
    ],
    invoices: [
      {
        id: "inv_1",
        invoiceNo: "INV-2026-001",
        clientId: "cli_2",
        projectId: "prj_2",
        title: "Kinetix SaaS — Milestone 1 Deposit",
        lineItems: [
          { id: "li_1", description: "Wireframes & Design Tokens", amount: 1500 },
        ],
        amount: 1500,
        currency: "USD",
        status: "paid",
        dueDate: "2026-12-15",
        paidAt: now,
        createdAt: now,
      },
      {
        id: "inv_2",
        invoiceNo: "INV-2026-002",
        clientId: "cli_1",
        projectId: "prj_1",
        title: "Veridian Legal — Scoping & Kickoff Deposit",
        lineItems: [
          { id: "li_2", description: "Scope Freeze & Sitemap Sign-Off", amount: 800 },
        ],
        amount: 800,
        currency: "USD",
        status: "sent",
        dueDate: "2026-12-18",
        createdAt: now,
      },
    ],
    team: [
      {
        id: "mem_1",
        name: "Ankit Sharma",
        email: "ankit@safegig.studio",
        role: "owner",
        projectScope: "all",
        status: "active",
        joinedAt: now,
      },
      {
        id: "mem_2",
        name: "Priya Nair",
        email: "priya@safegig.studio",
        role: "editor",
        projectScope: "selected",
        status: "active",
        joinedAt: now,
      },
    ],
    notifications: [
      {
        id: "ntf_1",
        title: "SOW Signed by Elena Vance",
        body: "Kinetix SaaS — Onboarding & Billing Portal is now Scope Frozen & Active.",
        read: false,
        link: "/app/projects/prj_2",
        createdAt: now,
      },
      {
        id: "ntf_2",
        title: "Clarifications Pending",
        body: "Rohan Mehta has 4 unanswered questions on Veridian Legal.",
        read: false,
        link: "/app/projects/prj_1",
        createdAt: now,
      },
    ],
    settings: {
      workspaceName: "SafeGig Studio",
      ownerName: "Ankit Sharma",
      ownerEmail: "ankit@safegig.studio",
      defaultCurrency: "USD",
      defaultHourlyRate: 85,
      portalTagline: "Evidence-First Client Portal — Zero Assumptions, Clear Scope.",
      emailAlerts: true,
    },
  };
}

export function loadSaaSState(): SaaSState {
  if (typeof window === "undefined") {
    return createSeedState();
  }
  try {
    const raw = window.localStorage.getItem(SAAS_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedState();
      window.localStorage.setItem(SAAS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw) as SaaSState;
  } catch {
    return createSeedState();
  }
}

export function saveSaaSState(state: SaaSState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SAAS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in private browsing
  }
}
