import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Authenticated, AuthLoading, useMutation, useQuery } from "convex/react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel";
import ProfileFields from "@/components/profile-fields.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { useCurrentUser, type CurrentUser } from "@/hooks/use-current-user.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { useLanguage } from "@/lib/i18n/language-context.ts";
import { onboardingSchema } from "@/lib/profile-schemas.ts";

export const Route = createFileRoute("/_app/onboarding")({
  head: () => ({ meta: [{ title: "Join your campus · CampusHub BD" }] }),
  component: OnboardingPage,
});

function OnboardingPage() {
  return (
    <>
      <AuthLoading>
        <OnboardingSkeleton />
      </AuthLoading>
      <Authenticated>
        <OnboardingLoader />
      </Authenticated>
    </>
  );
}

function OnboardingSkeleton() {
  return <Skeleton className="mx-auto h-[460px] w-full max-w-xl rounded-xl" />;
}

function OnboardingLoader() {
  const user = useCurrentUser();
  const universities = useQuery(api.universities.listActive, {});
  if (!user || !universities) return <OnboardingSkeleton />;
  return <OnboardingForm user={user} universities={universities} />;
}

type FormValues = z.input<typeof onboardingSchema>;

function OnboardingForm({
  user,
  universities,
}: {
  user: CurrentUser;
  universities: Array<{ _id: Id<"universities">; name: string; nameBn: string; shortName: string }>;
}) {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const completeOnboarding = useMutation(api.users.completeOnboarding);
  const form = useForm<FormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      universityId: user.university?._id ?? "",
      displayName: user.displayName ?? "",
      department: user.department ?? "",
      year: user.year ?? undefined,
    },
  });
  const universityItems = Object.fromEntries(
    universities.map((u) => [u._id, `${u.shortName} · ${lang === "bn" ? u.nameBn : u.name}`]),
  );
  const locked = user.verificationStatus === "verified";

  const onSubmit = async (values: FormValues) => {
    const parsed = onboardingSchema.parse(values);
    const universityId = universities.find((u) => u._id === parsed.universityId)?._id;
    if (!universityId) return;
    try {
      const { verified } = await completeOnboarding({ ...parsed, universityId });
      toast.success(verified ? t.onboarding.successVerified : t.onboarding.successUnverified);
      await navigate({ to: "/campus" });
    } catch (error) {
      toast.error(getErrorMessage(error, t.common.error));
    }
  };

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <CardTitle className="font-display text-2xl">{t.onboarding.title}</CardTitle>
        <CardDescription>{t.onboarding.subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5">
            <FormField
              control={form.control}
              name="universityId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.onboarding.university}</FormLabel>
                  <Select
                    items={universityItems}
                    value={field.value || null}
                    disabled={locked}
                    onValueChange={(value) => {
                      if (value) field.onChange(value);
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t.onboarding.universityPlaceholder} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {universities.map((u) => (
                        <SelectItem key={u._id} value={u._id}>
                          {universityItems[u._id]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {locked ? <p className="text-xs text-muted-foreground">{t.profile.universityLocked}</p> : null}
                  <FormMessage />
                </FormItem>
              )}
            />
            <ProfileFields control={form.control} />
            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? <Spinner /> : null}
              {form.formState.isSubmitting ? t.onboarding.submitting : t.onboarding.submit}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}