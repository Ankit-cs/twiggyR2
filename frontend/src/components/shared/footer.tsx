"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Zap } from "lucide-react";

export default function Footer() {
  const [istTime, setIstTime] = useState("IST");

  useEffect(() => {
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date());
        setIstTime(`INDIA · ${formatted} IST`);
      } catch {
        setIstTime("INDIA · IST");
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 30000);
    return () => clearInterval(timer);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="border-t border-[#D8CBB3]/14 bg-[#161614] pt-12 pb-8 px-4 sm:px-8 text-[#9C9281] print:hidden">
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="md:col-span-4 space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#2F6BFF] fill-[#2F6BFF]" />
              <span className="font-mono text-sm font-bold tracking-[0.14em] uppercase text-[#EFE7D8]">
                SAFEGIG
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#9C9281] max-w-xs">
              Extract what&apos;s stated. Expose what&apos;s uncertain. Never invent what&apos;s missing.
            </p>
          </div>

          {/* Link Columns */}
          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-6 text-xs">
            <div className="space-y-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#2F6BFF]">
                EXPLORE
              </p>
              <ul className="space-y-1.5">
                <li><Link href="/" className="hover:text-[#EFE7D8] transition-colors">Home</Link></li>
                <li><a href="#workspace" className="hover:text-[#EFE7D8] transition-colors">Brief Reviewer</a></li>
                <li><a href="#how-it-works" className="hover:text-[#EFE7D8] transition-colors">How It Works</a></li>
                <li><Link href="/app" className="hover:text-[#EFE7D8] transition-colors">Launch Demo</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#2F6BFF]">
                WORKSPACE
              </p>
              <ul className="space-y-1.5">
                <li><Link href="/app/clients" className="hover:text-[#EFE7D8] transition-colors">Clients CRM</Link></li>
                <li><Link href="/app/projects" className="hover:text-[#EFE7D8] transition-colors">Projects</Link></li>
                <li><Link href="/app/invoices" className="hover:text-[#EFE7D8] transition-colors">Invoices</Link></li>
                <li><Link href="/login" className="hover:text-[#EFE7D8] transition-colors">Sign In</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#2F6BFF]">
                TRUST &amp; SECURITY
              </p>
              <ul className="space-y-1.5">
                <li><Link href="/privacy" className="hover:text-[#EFE7D8] transition-colors">Zero-Trace Mode</Link></li>
                <li><Link href="/privacy" className="hover:text-[#EFE7D8] transition-colors">On-Device Guarantee</Link></li>
                <li><a href="#how-it-works" className="hover:text-[#EFE7D8] transition-colors">Quote Verifier</a></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#2F6BFF]">
                LEGAL
              </p>
              <ul className="space-y-1.5">
                <li><Link href="/privacy" className="hover:text-[#EFE7D8] transition-colors">Privacy Policy</Link></li>
                <li><Link href="/privacy" className="hover:text-[#EFE7D8] transition-colors">Data Retention</Link></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="border-t border-[#D8CBB3]/12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px]">
          <span>© 2026 SafeGig. 100% On-Device Scoping &amp; Client CRM.</span>
          <div className="flex items-center gap-4 font-mono text-[10px]">
            <button
              type="button"
              onClick={scrollToTop}
              className="text-[#D8CBB3] hover:text-[#2F6BFF] transition-colors cursor-pointer uppercase"
            >
              BACK TO TOP ↑
            </button>
            <span className="rounded-md border border-[#D8CBB3]/18 bg-[#1E1E1C] px-2.5 py-1 text-[#D8CBB3]">
              {istTime}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
