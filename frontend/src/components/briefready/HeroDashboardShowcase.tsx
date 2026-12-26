"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  FileText,
  LayoutDashboard,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useSaaS } from "@/context/SaaSContext";
import { findVerbatimSpan } from "@/lib/briefready/verifier";

type ShowcaseTab = "overview" | "clients" | "projects" | "briefs" | "analytics";

const NAV_ITEMS: Array<{
  id: ShowcaseTab;
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", href: "/app", icon: LayoutDashboard },
  { id: "clients", label: "Clients", href: "/app/clients", icon: Users },
  { id: "projects", label: "Projects", href: "/app/projects", icon: Briefcase },
  { id: "briefs", label: "Briefs", href: "#workspace", icon: FileText },
  { id: "analytics", label: "Invoices", href: "/app/invoices", icon: BarChart3 },
];

const QUOTE_BARS = [
  { label: "Mon", value: 210, h: 42 },
  { label: "Tue", value: 340, h: 68 },
  { label: "Wed", value: 270, h: 54 },
  { label: "Thu", value: 440, h: 88 },
  { label: "Fri", value: 320, h: 64 },
  { label: "Sat", value: 486, h: 96 },
  { label: "Sun", value: 420, h: 78 },
];

const SAMPLE_PROBE_QUOTES = [
  "May 20, $4,500",
  "5-page Next.js site",
  "native iOS app",
];
const SAMPLE_SOURCE = "Build a 5-page Next.js site by May 20, $4,500 fixed budget.";

export function HeroDashboardShowcase() {
  const { state } = useSaaS();
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);
  const [probeIdx, setProbeIdx] = useState(0);

  const probeQuote = SAMPLE_PROBE_QUOTES[probeIdx];
  const probeSpan = useMemo(
    () => findVerbatimSpan(SAMPLE_SOURCE, probeQuote),
    [probeQuote]
  );

  const projectRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.projects
      .map((p) => {
        const client = state.clients.find((c) => c.id === p.clientId);
        return {
          id: p.id,
          client: client?.company || client?.name || "Client",
          title: p.title,
          stage: p.stage.replace("_", " "),
          readiness: p.brief ? `${p.brief.readiness.score}%` : "88%",
          amount: `${p.currency === "INR" ? "₹" : "$"}${p.budget.toLocaleString()}`,
        };
      })
      .filter(
        (r) =>
          !q ||
          r.client.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.stage.toLowerCase().includes(q)
      );
  }, [searchQuery, state.clients, state.projects]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.clients.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [searchQuery, state.clients]);

  const totalPipeline = useMemo(() => {
    const sum = state.projects.reduce((acc, p) => acc + (p.budget || 0), 0);
    return sum > 0 ? `$${sum.toLocaleString()}` : "$486,360.50";
  }, [state.projects]);

  const tabMetrics = useMemo(() => {
    const paidInvoices = state.invoices.filter((i) => i.status === "paid");
    const paidSum = paidInvoices.reduce((a, i) => a + i.amount, 0);
    const totalInvSum = state.invoices.reduce((a, i) => a + i.amount, 0);
    const activeClients = state.clients.filter(
      (c) => c.status === "active" || c.status === "retainer"
    ).length;
    const totalMilestones = state.projects.reduce(
      (a, p) => a + p.milestones.length,
      0
    );

    switch (activeTab) {
      case "clients":
        return {
          c1: { title: "Active & Retainers", delta: "+24%", val: `${activeClients}` },
          c2: {
            title: "Total Clients",
            delta: `${state.clients.length} CRM`,
            val: `${state.clients.length}`,
            bars: [50, 75, 40, 90, 65, 85, 70],
          },
          c3: {
            title: "Client Pipeline",
            delta: "+18%",
            val: totalPipeline,
            dual: [[60, 42], [80, 58], [50, 35], [92, 70], [74, 52], [88, 66]],
          },
        };
      case "projects":
        return {
          c1: { title: "Active Milestones", delta: "+12%", val: `${totalMilestones}` },
          c2: {
            title: "Projects Tracked",
            delta: "LIVE",
            val: `${state.projects.length}`,
            bars: [35, 60, 82, 55, 90, 72, 95],
          },
          c3: {
            title: "Project Value",
            delta: "+21%",
            val: totalPipeline,
            dual: [[40, 28], [65, 48], [85, 62], [70, 54], [95, 76], [82, 64]],
          },
        };
      case "briefs":
        return {
          c1: { title: "On-Device Latency", delta: "0 CLOUD", val: "11ms" },
          c2: {
            title: "Verbatim Grounded",
            delta: "LAYER 3",
            val: "100%",
            bars: [88, 92, 95, 90, 98, 96, 100],
          },
          c3: {
            title: "Vague Terms Caught",
            delta: "GUARD",
            val: "3,480",
            dual: [[65, 45], [75, 55], [88, 62], [72, 48], [94, 72], [90, 68]],
          },
        };
      case "analytics":
        return {
          c1: {
            title: "Collection Rate",
            delta: `${paidInvoices.length}/${state.invoices.length} PAID`,
            val: `${state.invoices.length ? Math.round((paidInvoices.length / state.invoices.length) * 100) : 0}%`,
          },
          c2: {
            title: "Paid Revenue",
            delta: "SETTLED",
            val: `$${paidSum.toLocaleString()}`,
            bars: [48, 72, 60, 85, 78, 92, 88],
          },
          c3: {
            title: "Total Invoiced",
            delta: "+27%",
            val: `$${totalInvSum.toLocaleString()}`,
            dual: [[52, 38], [74, 58], [66, 48], [88, 72], [80, 62], [96, 80]],
          },
        };
      default:
        return {
          c1: { title: "Scope Readiness", delta: "+18.4%", val: "94.2%" },
          c2: {
            title: "Quotes Verified",
            delta: "+32%",
            val: "2,486",
            bars: QUOTE_BARS.map((b) => b.h),
          },
          c3: {
            title: "Protected Pipeline",
            delta: "+14.6%",
            val: totalPipeline,
            dual: [[45, 30], [72, 52], [58, 40], [90, 66], [76, 58], [95, 74]],
          },
        };
    }
  }, [activeTab, state.clients, state.invoices, state.projects, totalPipeline]);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="relative mx-auto mt-10 w-full max-w-5xl text-left">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 h-56 w-3/4 rounded-full bg-[#2F6BFF]/20 blur-3xl"
      />

      <div className="relative rounded-2xl border border-[#D8CBB3]/18 bg-[#141413]/95 shadow-2xl overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-[56px_1fr]">
          {/* Interactive Left Rail */}
          <aside className="flex md:flex-col items-center justify-center md:justify-start gap-2.5 border-b md:border-b-0 md:border-r border-[#D8CBB3]/12 bg-[#111110] p-2.5 md:py-4">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  title={item.label}
                  aria-label={item.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#2F6BFF]/20 text-[#2F6BFF] border border-[#2F6BFF]/40"
                      : "text-[#9C9281] hover:text-[#EFE7D8] hover:bg-[#1E1E1C]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </aside>

          {/* Main Interactive Dashboard Canvas */}
          <div className="p-4 sm:p-5 space-y-4">
            {/* Top Bar with Working Search & Deep Link */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                <span className="text-xs font-semibold text-[#EFE7D8]">
                  {activeNav.label}
                </span>
                <label className="flex items-center gap-2 rounded-md border border-[#D8CBB3]/14 bg-[#1C1C1A] px-2.5 py-1 text-[11px] text-[#EFE7D8] flex-1 max-w-xs focus-within:border-[#2F6BFF]">
                  <Search className="h-3 w-3 text-[#9C9281] shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search briefs, clients, stages..."
                    className="w-full bg-transparent text-[11px] text-[#EFE7D8] placeholder:text-[#9C9281] focus:outline-none"
                  />
                </label>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#86EFAC]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                  ON-DEVICE ENGINE · 0 CLOUD KEYS
                </span>
                <Link
                  href={activeNav.href}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D8CBB3]/20 bg-[#1B1B19] hover:border-[#2F6BFF] px-2.5 py-1 text-[11px] text-[#EFE7D8] transition-colors"
                >
                  Open {activeNav.label}
                  <ArrowUpRight className="h-3 w-3 text-[#2F6BFF]" />
                </Link>
              </div>
            </div>

            {/* Row 1: 3-Column Chart Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* Card 1: Area Sparkline */}
              <div className="rounded-xl border border-[#D8CBB3]/14 bg-[#1B1B19] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#9C9281]">
                  <span>{tabMetrics.c1.title}</span>
                  <span className="text-[#86EFAC] font-mono">{tabMetrics.c1.delta}</span>
                </div>
                <div className="text-xl font-semibold text-[#EFE7D8]">{tabMetrics.c1.val}</div>
                <svg viewBox="0 0 220 64" className="w-full h-14">
                  <defs>
                    <linearGradient id="heroArea1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2F6BFF" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#2F6BFF" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 52 C35 46, 55 32, 95 36 C135 40, 165 18, 220 10 L220 64 L0 64 Z"
                    fill="url(#heroArea1)"
                  />
                  <path
                    d="M0 52 C35 46, 55 32, 95 36 C135 40, 165 18, 220 10"
                    fill="none"
                    stroke="#2F6BFF"
                    strokeWidth="2"
                  />
                </svg>
              </div>

              {/* Card 2: Interactive Electric Blue Bar Card */}
              <div className="rounded-xl bg-gradient-to-br from-[#2F6BFF] to-[#1E4ED8] p-3.5 text-white space-y-2 shadow-lg shadow-[#2F6BFF]/20">
                <div className="flex items-center justify-between text-[11px] text-white/80">
                  <span>{tabMetrics.c2.title}</span>
                  <span className="font-mono">
                    {hoveredBar !== null
                      ? `${QUOTE_BARS[hoveredBar].label}: ${tabMetrics.c2.bars[hoveredBar]}%`
                      : tabMetrics.c2.delta}
                  </span>
                </div>
                <div className="text-xl font-semibold">{tabMetrics.c2.val}</div>
                <div className="flex items-end gap-2 h-14 pt-2">
                  {tabMetrics.c2.bars.map((h, idx) => (
                    <button
                      key={QUOTE_BARS[idx]?.label ?? idx}
                      type="button"
                      onMouseEnter={() => setHoveredBar(idx)}
                      onMouseLeave={() => setHoveredBar(null)}
                      title={`${QUOTE_BARS[idx]?.label ?? idx}: ${h}%`}
                      className={`flex-1 rounded-t transition-all duration-300 cursor-pointer ${
                        hoveredBar === idx ? "bg-white" : "bg-white/80 hover:bg-white"
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>

              {/* Card 3: Protected Pipeline */}
              <div className="rounded-xl border border-[#D8CBB3]/14 bg-[#1B1B19] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#9C9281]">
                  <span>{tabMetrics.c3.title}</span>
                  <span className="text-[#86EFAC] font-mono">{tabMetrics.c3.delta}</span>
                </div>
                <div className="text-xl font-semibold text-[#EFE7D8]">{tabMetrics.c3.val}</div>
                <div className="flex items-end gap-2.5 h-14 pt-2">
                  {tabMetrics.c3.dual.map(([a, b], idx) => (
                    <div key={idx} className="flex-1 flex items-end gap-0.5 h-full">
                      <div className="flex-1 rounded-t bg-[#2F6BFF] transition-all duration-300" style={{ height: `${a}%` }} />
                      <div className="flex-1 rounded-t bg-[#22C55E]/70 transition-all duration-300" style={{ height: `${b}%` }} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Interactive Verifier Card + Live Tab Content + Stacked KPIs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
              {/* Interactive Verifier Probe Card */}
              <button
                type="button"
                onClick={() => setProbeIdx((i) => (i + 1) % SAMPLE_PROBE_QUOTES.length)}
                title="Click to test another quote against verifier.ts"
                className="lg:col-span-4 rounded-xl border border-[#2F6BFF]/35 hover:border-[#2F6BFF] bg-[#101010] p-3.5 font-mono text-[11px] leading-relaxed text-[#D8CBB3] shadow-lg text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between text-[10px] text-[#9C9281] mb-2">
                  <span className="inline-flex items-center gap-1 text-[#EFE7D8]">
                    <ShieldCheck className="h-3 w-3 text-[#22C55E]" />
                    verifier.ts
                  </span>
                  <span className="text-[#7BA4FF]">Click to test ↻</span>
                </div>
                <pre className="overflow-x-auto text-[10.5px] leading-5">
                  <code>
                    <span className="text-[#7BA4FF]">const</span>{" "}
                    <span className="text-[#EFE7D8]">span</span> ={" "}
                    <span className="text-[#86EFAC]">findVerbatimSpan</span>(
                    {"\n"}  rawText,{" "}
                    <span className="text-[#FDE68A]">&quot;{probeQuote}&quot;</span>
                    {"\n"});{"\n"}
                    <span className={probeSpan?.verified ? "text-[#86EFAC]" : "text-[#FDA4AF]"}>
                      // verified: {String(Boolean(probeSpan?.verified))}
                    </span>
                    {"\n"}
                    <span className="text-[#7BA4FF]">if</span> (!span?.verified) {"{"}
                    {"\n"}  item.status ={" "}
                    <span className="text-[#FDA4AF]">&quot;unclear&quot;</span>;
                    {"\n"}
                    {"}"}
                  </code>
                </pre>
              </button>

              {/* Center Interactive List (Switches by Left Rail Tab + Filters by Search) */}
              <div className="lg:col-span-5 rounded-xl border border-[#D8CBB3]/14 bg-[#1B1B19] p-3.5">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-semibold text-[#EFE7D8]">
                    {activeTab === "clients"
                      ? "Client Directory"
                      : activeTab === "analytics"
                        ? "Recent Invoices"
                        : "Active Client Scopes"}
                  </span>
                  <span className="font-mono text-[10px] text-[#9C9281]">
                    {activeTab === "clients"
                      ? `${filteredClients.length} CLIENTS`
                      : activeTab === "analytics"
                        ? `${state.invoices.length} INVOICES`
                        : `${projectRows.length} ACTIVE`}
                  </span>
                </div>

                <div className="space-y-2 text-[11px] max-h-[152px] overflow-y-auto pr-0.5">
                  {activeTab === "clients" ? (
                    filteredClients.slice(0, 4).map((c) => (
                      <Link
                        key={c.id}
                        href="/app/clients"
                        className="grid grid-cols-3 items-center gap-2 rounded-md border border-[#D8CBB3]/10 hover:border-[#2F6BFF]/60 bg-[#141413] px-2.5 py-1.5 transition-colors"
                      >
                        <span className="font-medium text-[#EFE7D8] truncate">{c.company || c.name}</span>
                        <span className="text-[#9C9281] truncate">{c.email}</span>
                        <span className="text-right font-mono uppercase text-[10px] text-[#86EFAC]">
                          {c.status}
                        </span>
                      </Link>
                    ))
                  ) : activeTab === "analytics" ? (
                    state.invoices.slice(0, 4).map((inv) => (
                      <Link
                        key={inv.id}
                        href="/app/invoices"
                        className="grid grid-cols-3 items-center gap-2 rounded-md border border-[#D8CBB3]/10 hover:border-[#2F6BFF]/60 bg-[#141413] px-2.5 py-1.5 transition-colors"
                      >
                        <span className="font-medium text-[#EFE7D8] truncate">{inv.invoiceNo}</span>
                        <span className="text-[#9C9281] truncate capitalize">{inv.status}</span>
                        <span className="text-right font-mono text-[#EFE7D8]">
                          ${inv.amount.toLocaleString()}
                        </span>
                      </Link>
                    ))
                  ) : projectRows.length > 0 ? (
                    projectRows.slice(0, 4).map((row) => (
                      <Link
                        key={row.id}
                        href={`/app/projects/${row.id}`}
                        className="grid grid-cols-4 items-center gap-2 rounded-md border border-[#D8CBB3]/10 hover:border-[#2F6BFF]/60 bg-[#141413] px-2.5 py-1.5 transition-colors"
                      >
                        <span className="font-medium text-[#EFE7D8] truncate">{row.client}</span>
                        <span className="text-[#9C9281] truncate capitalize">{row.stage}</span>
                        <span className="inline-flex items-center gap-1 text-[#86EFAC] font-mono">
                          <CheckCircle2 className="h-3 w-3" />
                          {row.readiness}
                        </span>
                        <span className="text-right font-mono text-[#EFE7D8]">{row.amount}</span>
                      </Link>
                    ))
                  ) : (
                    <div className="rounded-md border border-[#D8CBB3]/10 bg-[#141413] px-3 py-4 text-center text-[#9C9281]">
                      No matches for &quot;{searchQuery}&quot;.
                    </div>
                  )}
                </div>
              </div>

              {/* 2 Stacked KPI Sparkline Cards */}
              <div className="lg:col-span-3 flex flex-col gap-3.5">
                <a
                  href="#workspace"
                  className="flex-1 rounded-xl border border-[#D8CBB3]/14 hover:border-[#2F6BFF]/50 bg-[#1B1B19] p-3.5 flex items-center justify-between gap-2 transition-colors"
                >
                  <div>
                    <div className="text-[11px] text-[#9C9281]">Active Projects</div>
                    <div className="text-lg font-semibold text-[#EFE7D8]">
                      {state.projects.length}
                    </div>
                  </div>
                  <svg viewBox="0 0 80 32" className="w-20 h-8">
                    <path
                      d="M0 24 Q18 10, 36 18 T80 6"
                      fill="none"
                      stroke="#2F6BFF"
                      strokeWidth="2"
                    />
                  </svg>
                </a>

                <Link
                  href="/app/clients"
                  className="flex-1 rounded-xl border border-[#D8CBB3]/14 hover:border-[#22C55E]/50 bg-[#1B1B19] p-3.5 flex items-center justify-between gap-2 transition-colors"
                >
                  <div>
                    <div className="text-[11px] text-[#9C9281]">Clients Managed</div>
                    <div className="text-lg font-semibold text-[#EFE7D8]">
                      {state.clients.length}
                    </div>
                  </div>
                  <svg viewBox="0 0 80 32" className="w-20 h-8">
                    <path
                      d="M0 26 Q22 20, 44 12 T80 4"
                      fill="none"
                      stroke="#22C55E"
                      strokeWidth="2"
                    />
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
