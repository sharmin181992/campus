import { Link, useLocation } from "@tanstack/react-router";
import { Home, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import BrandMark from "@/components/brand-mark.tsx";
import LanguageToggle from "@/components/language-toggle.tsx";
import ThemeToggle from "@/components/theme-toggle.tsx";
import { useLanguage } from "@/lib/i18n/language-context.ts";
import { site } from "@/lib/site.ts";
import { cn } from "@/lib/utils.ts";

const NAV_ICONS = { campus: Home, profile: UserRound } as const;

/** Top bar on desktop, bottom tab bar on phones. */
export default function AppShell({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4">
          <Link to="/campus" className="cursor-pointer">
            <BrandMark />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {site.nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
                  pathname.startsWith(item.to) && "bg-secondary text-secondary-foreground",
                )}
              >
                {t.nav[item.key]}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-24 md:pb-10">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        {site.nav.map((item) => {
          const Icon = NAV_ICONS[item.key];
          const active = pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex flex-1 cursor-pointer flex-col items-center gap-0.5 py-2.5 text-xs font-medium text-muted-foreground",
                active && "text-primary",
              )}
            >
              <Icon className="size-5" />
              {t.nav[item.key]}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}