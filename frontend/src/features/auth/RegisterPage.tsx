import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useAuth, usePublicConfig } from "@/app/providers";
import { MotionButton } from "@/components/ui/motion-button";
import { Field, Input } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api";
import { registerSchema, type RegisterValues } from "@/lib/schemas";
import { cn, homeFor } from "@/lib/utils";
import { AuthCard } from "./AuthCard";

export default function RegisterPage() {
  const { register: signUp, user } = useAuth();
  const config = usePublicConfig();
  const domains = config.data?.college_email_domains ?? DEFAULT_DOMAINS;
  const schema = useMemo(() => registerSchema(domains), [domains]);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next") : null;
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email_id: "", department: "", password: "", confirm: "", accept_privacy: false as unknown as true },
  });
  const { errors, isSubmitting } = form.formState;

  if (user) return <Navigate to={next ?? homeFor(user.role)} replace />;

  const onSubmit = form.handleSubmit(async ({ confirm: _c, ...values }) => {
    setFormError(null);
    try {
      const u = await signUp({ ...values, department: values.department || null });
      toast.success("Account created — welcome to AquaTrace!");
      navigate(next ?? homeFor(u.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.fieldErrors();
        for (const [k, v] of Object.entries(fields)) form.setError(k as keyof RegisterValues, { message: v });
        if (!Object.keys(fields).length) setFormError(err.message);
      } else setFormError("Could not create the account. Try again.");
    }
  });

  return (
    <AuthCard
      title="Create your account"
      subtitle="Students and volunteers sign up here. Staff accounts are created by the facility in-charge."
      footer={
        <>
          Already registered?{" "}
          <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Full name" htmlFor="name" error={errors.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        <Field label="College email" htmlFor="email" error={errors.email_id?.message} hint={`Only @${domains.join(", @")} addresses.`}>
          <Input id="email" type="email" inputMode="email" autoComplete="email" placeholder={`you@${domains[0]}`} aria-invalid={!!errors.email_id} {...form.register("email_id")} />
        </Field>
        <Field label="Department (optional)" htmlFor="dept" error={errors.department?.message}>
          <Input id="dept" placeholder="e.g. CSE" {...form.register("department")} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="pw" error={errors.password?.message}>
            <Input id="pw" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...form.register("password")} />
          </Field>
          <Field label="Confirm password" htmlFor="pw2" error={errors.confirm?.message}>
            <Input id="pw2" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm} {...form.register("confirm")} />
          </Field>
        </div>

        <div className={cn("rounded-2xl border border-border bg-surface-2 p-4", errors.accept_privacy && "animate-shake border-poor")}>
          <div className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="text-sm">
              <p className="font-semibold">Privacy notice</p>
              <p className="mt-1 text-muted">
                We collect only your <strong className="text-text">name, college email and role</strong> (plus an optional department).
                Photos you upload should show the <strong className="text-text">site, not people</strong> — the in-charge removes photos that show faces.
              </p>
            </div>
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm font-medium">
            <input type="checkbox" className="size-5 accent-[var(--primary)]" {...form.register("accept_privacy")} />I understand and agree
          </label>
          {errors.accept_privacy && <p role="alert" className="mt-2 text-sm font-medium text-poor">{errors.accept_privacy.message}</p>}
        </div>

        {formError && <p role="alert" className="rounded-xl bg-poor-bg px-3 py-2.5 text-sm font-medium text-poor">{formError}</p>}
        <MotionButton type="submit" size="lg" className="w-full" loading={isSubmitting}>
          <UserPlus /> Create account
        </MotionButton>
      </form>
    </AuthCard>
  );
}

const DEFAULT_DOMAINS = ["bmsit.in"];
