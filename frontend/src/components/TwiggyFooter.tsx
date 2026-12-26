import Link from "next/link";

const GITHUB_REPO_URL = "https://github.com/Ankit-cs/twiggyR2";

export function TwiggyFooter() {
  return (
    <footer className="border-t border-black/10 bg-[#005C47] text-white pb-16 md:pb-0">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FD550A] text-xs font-black text-white">
            TG
          </span>
          <div>
            <p className="text-sm font-black tracking-tight">TWIGGY GENIE</p>
            <p className="text-xs text-white/75">
              Go + Fiber v3 · Streamable HTTP MCP · Next.js 16
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-white/85">
          <Link href="/app" className="hover:text-[#E0F354]">
            Genie
          </Link>
          <Link href="/app/explore" className="hover:text-[#E0F354]">
            Explore
          </Link>
          <Link href="/app/group" className="hover:text-[#E0F354]">
            Group Order
          </Link>
          <Link href="/app/break" className="hover:text-[#E0F354]">
            Break Lab
          </Link>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#E0F354] px-3.5 py-1.5 text-xs font-black text-[#141414] transition hover:bg-[#D4E83E]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
            >
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
            </svg>
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
