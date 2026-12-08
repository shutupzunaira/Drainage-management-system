import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useAuth } from "@/app/providers";
import { MotionButton } from "@/components/ui/motion-button";
import { Field, Input } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api";
import { loginSchema, type LoginValues } from "@/lib/schemas";
import { homeFor } from "@/lib/utils";
import { AuthCard } from "./AuthCard";

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

export default function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [show, setShow] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email_id: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  if (user) return <Navigate to={next ?? homeFor(user.role)} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const u = await login(values.email_id, values.password);
      toast.success(`Welcome back, ${u.name.split(" ")[0]}!`);
      navigate(next ?? homeFor(u.role), { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not log in. Try again.");
    }
  });

  return (
    <AuthCard
      title="Log in"
      subtitle={next?.startsWith("/log/") ? "Log in to report this site." : "Use your college email and password."}
      footer={
        <>
          New here?{" "}
          <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">
            Create a student account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="College email" htmlFor="email" error={errors.email_id?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="you@bmsit.in"
            aria-invalid={!!errors.email_id}
            aria-describedby={errors.email_id ? "email-error" : undefined}
            {...form.register("email_id")}
          />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <div className="relative">
            <Input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              className="pr-12"
              {...form.register("password")}
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-lg text-muted hover:text-text"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </div>
        </Field>
        {formError && (
          <p role="alert" className="animate-shake rounded-xl bg-poor-bg px-3 py-2.5 text-sm font-medium text-poor">
            {formError}
          </p>
        )}
        <MotionButton type="submit" size="lg" className="w-full" loading={isSubmitting}>
          <LogIn /> Log in
        </MotionButton>
      </form>
    </AuthCard>
  );
}
