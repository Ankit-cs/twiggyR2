"use client";

import Link from "next/link";
import { Zap } from "lucide-react";

function SiteNavbar() {
  return (
    <div className="sticky top-0 z-50 print:hidden">
      {/* Top Electric Blue Announcement Strip */}
      <div className="w-full bg-[#2F6BFF] text-white text-[11px] font-medium py-1.5 px-4 text-center flex items-center justify-center gap-2">
        <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider">
          NEW
        </span>
        <span>
          100% On-Device Brief Auditing · Client CRM, Milestones, Portal &amp; Invoicing →
        </span>
      </div>

      {/* Main Charcoal Header */}
      <header className="h-[68px] border-b border-[#D8CBB3]/14 bg-[#1E1E1C]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex items-center gap-8">
            <Link className="flex items-center gap-2 group" href="/">
              <Zap className="w-4 h-4 text-[#D8CBB3] fill-[#D8CBB3]" />
              <span className="font-mono text-sm font-bold tracking-[0.12em] uppercase text-[#EFE7D8]">
                SAFEGIG
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-[12px] font-medium text-[#9C9281]">
              <a href="#workspace" className="hover:text-[#EFE7D8] transition-colors">
                Brief Reviewer
              </a>
              <Link href="/app" className="hover:text-[#EFE7D8] transition-colors">
                Dashboard
              </Link>
              <Link href="/app/clients" className="hover:text-[#EFE7D8] transition-colors">
                Clients
              </Link>
              <Link href="/app/projects" className="hover:text-[#EFE7D8] transition-colors">
                Projects
              </Link>
              <Link href="/app/invoices" className="hover:text-[#EFE7D8] transition-colors">
                Invoices
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-md border border-[#D8CBB3]/25 hover:border-[#D8CBB3]/50 px-3.5 text-xs font-medium text-[#D8CBB3] transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/app"
              className="inline-flex h-9 items-center justify-center rounded-md bg-[#2F6BFF] hover:bg-[#2458DC] px-4 text-xs font-semibold text-white transition-colors"
            >
              Launch Demo
            </Link>
          </div>
        </div>
      </header>
    </div>
  );
}

export default SiteNavbar;
