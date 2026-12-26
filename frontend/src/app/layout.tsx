import type { Metadata } from "next";
import "./globals.css";
import { TwiggyProvider } from "@/context/TwiggyContext";
import { TwiggyFooter } from "@/components/TwiggyFooter";

export const metadata: Metadata = {
  title: "Twiggy Genie — Fresh AI Food Ordering & MCP Platform",
  description:
    "Order safe, constraint-verified food across 6 cities with Twiggy Genie. Powered by deterministic MCP guardrails, Hinglish + Voice ordering, and live tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans bg-[#F7F5EE] text-[#141414] selection:bg-[#E0F354] selection:text-[#141414]">
        <TwiggyProvider>
          <div className="flex-1">{children}</div>
          <TwiggyFooter />
        </TwiggyProvider>
      </body>
    </html>
  );
}
