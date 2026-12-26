"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Receipt, ShieldAlert, Sparkles, User as UserIcon, Users } from "lucide-react";

const TABS = [
  { href: "/app", label: "Genie", icon: Sparkles },
  { href: "/app/explore", label: "Explore", icon: Compass },
  { href: "/app/orders", label: "Orders", icon: Receipt },
  { href: "/app/group", label: "Group", icon: Users },
  { href: "/app/break", label: "Break", icon: ShieldAlert },
  { href: "/app/profile", label: "Profile", icon: UserIcon },
];

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-black/10 bg-[#F7F5EE]/95 px-2 py-2 backdrop-blur md:hidden"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-4 py-1 text-[11px] font-bold transition ${
              active ? "bg-[#005C47] text-[#E0F354]" : "text-[#5C5B55]"
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
