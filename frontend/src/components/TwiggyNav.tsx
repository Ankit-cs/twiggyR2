"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTwiggy } from "@/context/TwiggyContext";
import { LogOut, Sparkles, Compass, User as UserIcon, ShieldCheck, ShieldAlert, Users, Receipt } from "lucide-react";
import { MobileTabBar } from "./MobileTabBar";

export function TwiggyNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, cart, logout } = useTwiggy();

  const navItems = [
    { href: "/app", label: "Genie Chat", icon: Sparkles },
    { href: "/app/explore", label: "Explore Menu", icon: Compass },
    { href: "/app/orders", label: "Orders", icon: Receipt },
    { href: "/app/group", label: "Group", icon: Users },
    { href: "/app/break", label: "Break Lab", icon: ShieldAlert },
    { href: "/app/profile", label: "Profile", icon: UserIcon },
  ];

  return (
    <>
    <header className="sticky top-0 z-30 border-b border-black/10 bg-[#F7F5EE]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FD550A] font-black text-white shadow-sm">
              TG
            </span>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-[#141414]">
                TWIGGY GENIE
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-widest text-[#005C47]">
                MCP Commerce Agent
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#005C47] text-white"
                      : "text-[#141414]/75 hover:bg-black/5 hover:text-[#141414]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {user && (
            <div className="hidden items-center gap-2 rounded-full border border-[#005C47]/20 bg-[#E0F354] px-3 py-1 text-xs font-bold text-[#141414] sm:flex">
              <ShieldCheck className="h-3.5 w-3.5 text-[#005C47]" />
              <span className="uppercase">{user.diet}</span>
              <span>·</span>
              <span>{user.city}</span>
              {user.allergens.length > 0 && (
                <>
                  <span>·</span>
                  <span className="text-[#FD550A]">
                    No {user.allergens.join(", ")}
                  </span>
                </>
              )}
            </div>
          )}

          {cart && cart.items.length > 0 && (
            <span className="rounded-full bg-[#FD550A] px-2.5 py-1 text-xs font-bold text-white">
              {cart.items.reduce((s, i) => s + i.quantity, 0)} in cart · ₹{cart.total_inr}
            </span>
          )}

          {user ? (
            <button
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="flex items-center gap-1 rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#141414] transition hover:bg-black/5"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="rounded-full bg-[#FD550A] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#E04704]"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
    <MobileTabBar />
    </>
  );
}
