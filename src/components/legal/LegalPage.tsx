import type { ReactNode } from "react";
import Link from "next/link";

export const LEGAL_LAST_UPDATED = "December 28, 2026";
export const PUBLIC_SUPPORT_EMAIL = "jason@suprahai.com";

export const LEGAL_LINKS = [
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/support", label: "Support" },
  { href: "/delete-account", label: "Account Deletion" },
] as const;

export function LegalSectionHeading({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      className="scroll-mt-24 text-base font-black uppercase tracking-[0.12em] text-foreground sm:text-lg"
    >
      {children}
    </h2>
  );
}

export function LegalPage({
  badge = "Suprah.AI",
  title,
  accent,
  lastUpdated = LEGAL_LAST_UPDATED,
  intro,
  sections,
  children,
}: {
  badge?: string;
  title: string;
  accent: string;
  lastUpdated?: string;
  intro: ReactNode;
  sections?: ReadonlyArray<{ id: string; label: string }>;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-dvh bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[linear-gradient(to_right,rgba(120,120,120,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(120,120,120,0.05)_1px,transparent_1px)] bg-size-[48px_48px] mask-[radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent_80%)]" />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(700px_circle_at_15%_-5%,rgba(16,185,129,0.06),transparent_55%),radial-gradient(600px_circle_at_85%_0%,rgba(34,211,238,0.04),transparent_55%)]" />

      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="relative overflow-hidden rounded-3xl border border-white/10 bg-card/40 px-5 py-7 backdrop-blur-xl sm:px-8 sm:py-9">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -right-20 -top-24 size-64 rounded-full bg-emerald-500/10 blur-3xl" />
            <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-emerald-400/50 to-transparent" />
          </div>
          <div className="relative">
            <span className="inline-flex items-center rounded-full border border-emerald-500/25 bg-emerald-500/8 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-emerald-500">
              {badge}
            </span>
            <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-4xl">
              {title}{" "}
              <span className="bg-linear-to-r from-green-400 to-emerald-400 bg-clip-text text-transparent">
                {accent}
              </span>
            </h1>
            <p className="mt-2 text-xs font-medium text-muted-foreground/70 sm:text-sm">
              Last updated: {lastUpdated} ·{" "}
              <a
                href="https://www.suprah-app.com"
                className="text-emerald-500 hover:text-emerald-400 transition-colors"
              >
                www.suprah-app.com
              </a>
            </p>
          </div>
        </header>

        <div className="mt-6 space-y-4 text-sm leading-relaxed text-foreground/80">{intro}</div>

        {sections && sections.length > 0 ? (
          <nav
            aria-label="Table of contents"
            className="mt-6 rounded-2xl border border-border/30 bg-background/40 p-4 sm:p-5"
          >
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">
              On this page
            </p>
            <ul className="mt-2.5 grid gap-x-6 gap-y-1.5 text-xs font-medium sm:grid-cols-2">
              {sections.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="text-foreground/70 transition-colors hover:text-emerald-500"
                  >
                    {section.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <div className="mt-8 space-y-10 text-sm leading-relaxed text-foreground/80">{children}</div>

        <footer className="mt-12 border-t border-border/30 pt-6 text-center">
          <nav aria-label="Legal and support" className="mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium">
            {LEGAL_LINKS.map((link, index) => (
              <span key={link.href} className="inline-flex items-center gap-x-3">
                {index > 0 ? <span className="text-muted-foreground/40">·</span> : null}
                <Link
                  href={link.href}
                  className="text-emerald-500 transition-colors hover:text-emerald-400"
                >
                  {link.label}
                </Link>
              </span>
            ))}
          </nav>
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/50">
            © {new Date().getFullYear()} Suprah.ai LLC · Last updated {lastUpdated}
          </p>
          <Link
            href="/"
            className="mt-2 inline-block text-xs font-medium text-emerald-500 transition-colors hover:text-emerald-400"
          >
            ← Back to Suprah.AI
          </Link>
        </footer>
      </main>
    </div>
  );
}
