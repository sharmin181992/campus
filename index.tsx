import { createFileRoute } from "@tanstack/react-router";
import { Authenticated, AuthLoading } from "convex/react";
import { Info } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { POST_CATEGORIES, POST_STATUSES } from "@/convex/shared/postRules.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import VerificationCard from "@/components/verification-card.tsx";
import { useCurrentUser } from "@/hooks/use-current-user.ts";
import { useDebounce } from "@/hooks/use-debounce.ts";
import { useLanguage } from "@/lib/i18n/language-context.ts";
import { CampusAside, CampusBanner } from "./-components/campus-banner.tsx";
import FeedFilters from "./-components/feed-filters.tsx";
import FinishSetupEmpty from "./-components/finish-setup-empty.tsx";
import PostComposer from "./-components/post-composer.tsx";
import { FeedSkeleton, PostFeed, SavedFeed } from "./-components/post-feed.tsx";

const TABS = ["all", "needs", "posts", "saved"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_app/campus/")({
  validateSearch: z.object({
    tab: z.enum(TABS).optional().catch(undefined),
    category: z.enum(POST_CATEGORIES).optional().catch(undefined),
    status: z.enum(POST_STATUSES).optional().catch(undefined),
  }),
  head: () => ({ meta: [{ title: "My campus · CampusHub BD" }] }),
  component: CampusPage,
});

function isTab(value: unknown): value is Tab {
  return typeof value === "string" && (TABS as readonly string[]).includes(value);
}

function CampusPage() {
  return (
    <>
      <AuthLoading>
        <CampusSkeleton />
      </AuthLoading>
      <Authenticated>
        <CampusContent />
      </Authenticated>
    </>
  );
}

function CampusSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-32 w-full rounded-2xl" />
      <Skeleton className="h-10 w-full rounded-lg" />
      <FeedSkeleton />
    </div>
  );
}

function CampusContent() {
  const user = useCurrentUser();
  const { t } = useLanguage();
  const navigate = Route.useNavigate();
  const { tab = "all", category, status } = Route.useSearch();
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search.trim(), 350);

  if (user === undefined) return <CampusSkeleton />;
  if (user === null) return null;
  if (!user.onboarded || !user.university) return <FinishSetupEmpty />;

  const verified = user.verificationStatus === "verified";
  const kind = tab === "needs" ? "need" : tab === "posts" ? "post" : undefined;
  const hasFilters = Boolean(category || status || debouncedSearch);
  const clearFilters = () => {
    setSearch("");
    void navigate({ search: (prev) => ({ ...prev, category: undefined, status: undefined }) });
  };
  const composer = verified ? <PostComposer defaultKind={tab === "posts" ? "post" : "need"} /> : null;

  return (
    <div className="flex flex-col gap-5">
      <CampusBanner user={user} />
      {!verified ? <VerificationCard user={user} /> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <Tabs
              value={tab}
              onValueChange={(value) => {
                if (isTab(value)) void navigate({ search: (prev) => ({ ...prev, tab: value === "all" ? undefined : value }) });
              }}
              className="min-w-0"
            >
              <TabsList className="h-10">
                {TABS.map((key) => (
                  <TabsTrigger key={key} value={key} className="cursor-pointer px-2.5 sm:px-3">
                    {t.feed.tabs[key]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="hidden shrink-0 sm:block">{composer}</div>
          </div>

          {!verified ? (
            <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              <Info className="size-4 shrink-0" />
              {t.feed.verifyToPost}
            </p>
          ) : null}

          {tab === "saved" ? (
            <SavedFeed canAct={verified} />
          ) : (
            <>
              <FeedFilters
                search={search}
                category={category}
                status={status}
                onSearch={setSearch}
                onCategory={(value) => void navigate({ search: (prev) => ({ ...prev, category: value }) })}
                onStatus={(value) => void navigate({ search: (prev) => ({ ...prev, status: value }) })}
              />
              <PostFeed
                filters={{ kind, category, status, search: debouncedSearch || undefined }}
                canAct={verified}
                hasFilters={hasFilters}
                onClearFilters={clearFilters}
                emptyAction={composer}
              />
            </>
          )}
        </div>
        <div className="hidden lg:block">
          <CampusAside />
        </div>
      </div>

      {composer ? <div className="fixed right-4 bottom-20 z-30 sm:hidden">{composer}</div> : null}
    </div>
  );
}
