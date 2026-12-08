/** Admin user management: create Staff/Admin, change roles, deactivate. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { Power, Search, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useAuth, usePublicConfig } from "@/app/providers";
import { PageTransition } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, Field, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import { userFormSchema, type UserFormValues } from "@/lib/schemas";
import type { Role, User } from "@/lib/types";
import { cn, formatDate, initials } from "@/lib/utils";

export default function UsersPage() {
  const { user: me } = useAuth();
  const client = useQueryClient();
  const users = useQuery({ queryKey: qk.users, queryFn: () => api<{ items: User[] }>("/users") });
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [creating, setCreating] = useState(false);

  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<Pick<User, "role" | "is_active">> }) => api<User>(`/users/${id}`, { method: "PATCH", json: body }),
    onMutate: async ({ id, body }) => {
      await client.cancelQueries({ queryKey: qk.users });
      const prev = client.getQueryData<{ items: User[] }>(qk.users);
      client.setQueryData<{ items: User[] }>(qk.users, (old) => old && { items: old.items.map((u) => (u.user_id === id ? { ...u, ...body } : u)) });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) client.setQueryData(qk.users, ctx.prev);
      toast.error((e as Error).message);
    },
    onSuccess: (u) => toast.success(`${u.name} updated`),
    onSettled: () => {
      client.invalidateQueries({ queryKey: qk.users });
      client.invalidateQueries({ queryKey: qk.staff });
    },
  });

  const list = useMemo(
    () => (users.data?.items ?? []).filter((u) => (!role || u.role === role) && `${u.name} ${u.email_id} ${u.department ?? ""}`.toLowerCase().includes(q.toLowerCase())),
    [users.data, q, role],
  );

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Admin"
        title="Users"
        description="Students self-register. Only the in-charge creates Staff and Admin accounts."
        actions={
          <Button onClick={() => setCreating(true)}>
            <UserPlus /> Add user
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3.5 size-5 text-subtle" />
          <Input className="pl-11" placeholder="Search name, email, department" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        </div>
        <Select className="sm:w-44" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
          <option value="">All roles</option>
          <option>Student</option>
          <option>Staff</option>
          <option>Admin</option>
        </Select>
      </div>
      <div className="glass overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-muted">
              <tr className="border-b border-border">
                {["User", "Role", "Department", "Activity", "Joined", "Status"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 text-left font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.isPending && (
                <tr>
                  <td colSpan={6} className="p-4">
                    <Skeleton className="h-48" />
                  </td>
                </tr>
              )}
              <AnimatePresence initial={false}>
                {list.map((u) => {
                  const self = u.user_id === me?.user_id;
                  return (
                    <motion.tr key={u.user_id} layout initial={{ opacity: 0 }} animate={{ opacity: u.is_active ? 1 : 0.55 }} exit={{ opacity: 0 }} className="border-b border-border/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid size-9 place-items-center rounded-xl bg-surface-2 text-xs font-bold text-primary">{initials(u.name)}</span>
                          <div>
                            <p className="font-semibold">
                              {u.name} {self && <span className="text-xs text-muted">(you)</span>}
                            </p>
                            <p className="text-xs text-muted">{u.email_id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={u.role}
                          disabled={self}
                          onChange={(e) => update.mutate({ id: u.user_id, body: { role: e.target.value as Role } })}
                          className="h-10 w-32 text-sm"
                          aria-label={`Role for ${u.name}`}
                        >
                          <option>Student</option>
                          <option>Staff</option>
                          <option>Admin</option>
                        </Select>
                      </td>
                      <td className="px-4 py-3 text-muted">{u.department ?? "—"}</td>
                      <td className="px-4 py-3 text-muted">
                        {u.log_count ?? 0} logs{u.role === "Staff" && <> · {u.open_tasks ?? 0} open tasks</>}
                      </td>
                      <td className="px-4 py-3 text-muted">{formatDate(u.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Badge tone={u.is_active ? "good" : "neutral"}>{u.is_active ? "Active" : "Deactivated"}</Badge>
                          {!self && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className={cn(u.is_active ? "text-poor" : "text-good")}
                              onClick={() => update.mutate({ id: u.user_id, body: { is_active: !u.is_active } })}
                              aria-label={u.is_active ? `Deactivate ${u.name}` : `Activate ${u.name}`}
                            >
                              <Power />
                            </Button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      </div>
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} />
    </PageTransition>
  );
}

function CreateUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const config = usePublicConfig();
  const domains = config.data?.college_email_domains ?? DEFAULT_DOMAINS;
  const schema = useMemo(() => userFormSchema(domains), [domains]);
  const client = useQueryClient();
  const form = useForm<UserFormValues>({ resolver: zodResolver(schema), defaultValues: { name: "", email_id: "", role: "Staff", department: "", password: "" } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (v) => {
    try {
      const u = await api<User>("/users", { json: { ...v, department: v.department || null } });
      toast.success(`${u.role} account created for ${u.name}`, { description: "Share the temporary password with them securely." });
      client.invalidateQueries({ queryKey: qk.users });
      client.invalidateQueries({ queryKey: qk.staff });
      form.reset();
      onClose();
    } catch (e) {
      const err = e as ApiError;
      Object.entries(err.fieldErrors()).forEach(([k, m]) => form.setError(k as keyof UserFormValues, { message: m }));
      if (!Object.keys(err.fieldErrors()).length) toast.error(err.message);
    }
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Add a user"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={isSubmitting}>
            Create account
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label="Name" htmlFor="u-name" error={errors.name?.message}>
          <Input id="u-name" {...form.register("name")} aria-invalid={!!errors.name} />
        </Field>
        <Field label="College email" htmlFor="u-email" error={errors.email_id?.message}>
          <Input id="u-email" type="email" {...form.register("email_id")} aria-invalid={!!errors.email_id} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Role" htmlFor="u-role" error={errors.role?.message}>
            <Select id="u-role" {...form.register("role")}>
              <option>Staff</option>
              <option>Admin</option>
              <option>Student</option>
            </Select>
          </Field>
          <Field label="Department" htmlFor="u-dept" error={errors.department?.message}>
            <Input id="u-dept" placeholder="Maintenance" {...form.register("department")} />
          </Field>
        </div>
        <Field label="Temporary password" htmlFor="u-pw" error={errors.password?.message} hint="8+ characters with a letter and a number.">
          <Input id="u-pw" type="text" autoComplete="off" {...form.register("password")} aria-invalid={!!errors.password} />
        </Field>
      </form>
    </Dialog>
  );
}

const DEFAULT_DOMAINS = ["bmsit.in"];
