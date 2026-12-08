/** Admin site register: list / add / edit / deactivate, QR downloads, print sheet. */
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Download, History, MapPin, Pencil, Plus, Power, Printer, QrCode, Search } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Link } from "react-router";
import { toast } from "sonner";
import { usePublicConfig } from "@/app/providers";
import { PageTransition } from "@/components/motion";
import { SiteTypeIcon } from "@/components/SiteTypeIcon";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton } from "@/components/ui/primitives";
import { api, ApiError, qrUrl } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import { siteFormSchema, type SiteFormValues } from "@/lib/schemas";
import { SITE_TYPES, type Site } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";

const MapPicker = lazy(() => import("./MapPicker"));

export default function SitesAdminPage() {
  const sites = useQuery({
    queryKey: qk.sites({ include_inactive: true }),
    queryFn: () => api<{ items: Site[] }>("/sites", { query: { include_inactive: true } }),
  });
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<Site | "new" | null>(null);
  const [qrFor, setQrFor] = useState<Site | null>(null);
  const client = useQueryClient();

  const toggle = useMutation({
    mutationFn: (s: Site) => api<Site>(`/sites/${s.site_id}`, { method: "PATCH", json: { is_active: !s.is_active } }),
    onSuccess: (s) => {
      toast.success(`${s.site_id} ${s.is_active ? "reactivated" : "deactivated"}`);
      client.invalidateQueries({ queryKey: ["sites"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const list = useMemo(
    () =>
      (sites.data?.items ?? []).filter((s) => {
        if (type && s.site_type !== type) return false;
        if (status === "Inactive") return !s.is_active;
        if (status === "Needs a log" && !s.needs_log) return false;
        if (status && !["Inactive", "Needs a log"].includes(status) && (s.current_status ?? "Unlogged") !== status) return false;
        return `${s.site_id} ${s.site_name} ${s.location}`.toLowerCase().includes(q.toLowerCase());
      }),
    [sites.data, q, type, status],
  );

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Admin"
        title="Sites & QR codes"
        description="Every drain, manhole, sump, rainwater pit and pond on campus."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/admin/sites/print">
                <Printer /> Print QR sheet
              </Link>
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add site
            </Button>
          </>
        }
      />
      <Card className="mb-4 grid grid-cols-1 gap-2 p-3 sm:grid-cols-[1fr_200px_200px]">
        <div className="relative">
          <Search className="absolute left-3.5 top-3.5 size-5 text-subtle" />
          <Input className="pl-11" placeholder="Search ID, name or location" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search sites" />
        </div>
        <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
          <option value="">All types</option>
          {SITE_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {["Good", "Moderate", "Poor", "Unlogged", "Needs a log", "Inactive"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </Card>

      {sites.isPending ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44" />)}</div>
      ) : !list.length ? (
        <Card>
          <EmptyState icon={<MapPin />} title="No sites match" description="Try another filter, or add a new site." />
        </Card>
      ) : (
        <LayoutGroup>
          <motion.div layout className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence>
              {list.map((s) => (
                <motion.div
                  key={s.site_id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: s.is_active ? 1 : 0.6, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  whileHover={{ y: -3 }}
                  className="glass flex flex-col rounded-2xl p-4"
                >
                  <div className="flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-primary">
                      <SiteTypeIcon type={s.site_type} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs font-semibold text-primary">{s.site_id}</p>
                      <p className="truncate font-semibold">{s.site_name}</p>
                      <p className="truncate text-xs text-muted">{s.location}</p>
                    </div>
                    <StatusBadge status={s.current_status} size="sm" pulse />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                    <Badge tone="neutral">{s.site_type}</Badge>
                    <Badge tone="neutral">Last log {timeAgo(s.last_log_at)}</Badge>
                    {s.needs_log && s.is_active && <Badge tone="moderate">Needs a log</Badge>}
                    {!s.is_active && <Badge tone="poor">Inactive</Badge>}
                  </div>
                  <div className="mt-auto flex flex-wrap gap-1 pt-3">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                      <Pencil /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setQrFor(s)}>
                      <QrCode /> QR
                    </Button>
                    <Button size="sm" variant="ghost" asChild>
                      <Link to={`/sites/${s.site_id}`}>
                        <History /> History
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" className={cn(s.is_active ? "text-poor" : "text-good")} loading={toggle.isPending && toggle.variables?.site_id === s.site_id} onClick={() => toggle.mutate(s)}>
                      <Power /> {s.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        </LayoutGroup>
      )}

      <SiteFormDialog site={editing} onClose={() => setEditing(null)} />
      <QrDialog site={qrFor} onClose={() => setQrFor(null)} />
    </PageTransition>
  );
}

function SiteFormDialog({ site, onClose }: { site: Site | "new" | null; onClose: () => void }) {
  const isNew = site === "new";
  const existing = site && site !== "new" ? site : null;
  const config = usePublicConfig();
  const center = config.data?.map_center ?? { lat: 13.1335, lng: 77.568 };
  const client = useQueryClient();
  const form = useForm<SiteFormValues>({ resolver: zodResolver(siteFormSchema) });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "site_type" });

  useEffect(() => {
    if (!site) return;
    form.reset(
      existing
        ? {
            site_name: existing.site_name,
            site_type: existing.site_type,
            location: existing.location,
            latitude: existing.latitude,
            longitude: existing.longitude,
          }
        : { site_name: "", site_type: "Open drain", location: "", latitude: undefined as unknown as number, longitude: undefined as unknown as number },
    );
  }, [site]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextId = useQuery({
    queryKey: ["next-id", type],
    queryFn: () => api<{ site_id: string }>("/sites/next-id", { query: { site_type: type } }),
    enabled: isNew && !!type,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (existing) {
        const { site_type: _t, ...rest } = values;
        await api(`/sites/${existing.site_id}`, { method: "PATCH", json: rest });
        toast.success(`${existing.site_id} updated`);
      } else {
        const created = await api<Site>("/sites", { json: values });
        toast.success(`Site ${created.site_id} created with its QR code`);
      }
      client.invalidateQueries({ queryKey: ["sites"] });
      onClose();
    } catch (e) {
      const err = e as ApiError;
      Object.entries(err.fieldErrors?.() ?? {}).forEach(([k, v]) => form.setError(k as keyof SiteFormValues, { message: v }));
      toast.error(err.message);
    }
  });

  return (
    <Dialog
      open={!!site}
      onOpenChange={(o) => !o && onClose()}
      title={existing ? `Edit ${existing.site_id}` : "Add a site"}
      description={isNew ? <>The ID is generated automatically{nextId.data && <> — this one will be <strong className="text-primary">{nextId.data.site_id}</strong></>}.</> : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSubmit} loading={isSubmitting}>
            {existing ? "Save changes" : "Create site"}
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Field label="Site name" htmlFor="site_name" error={errors.site_name?.message}>
          <Input id="site_name" aria-invalid={!!errors.site_name} placeholder="e.g. Canteen Open Drain" {...form.register("site_name")} />
        </Field>
        <Field label="Type" htmlFor="site_type" error={errors.site_type?.message} hint={existing ? "Type can't change because it is part of the site ID." : undefined}>
          <Select id="site_type" disabled={!!existing} {...form.register("site_type")}>
            {SITE_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Location description" htmlFor="location" error={errors.location?.message}>
          <Input id="location" aria-invalid={!!errors.location} placeholder="e.g. Behind the central canteen kitchen" {...form.register("location")} />
        </Field>
        <Controller
          control={form.control}
          name="latitude"
          render={({ field: lat }) => (
            <Controller
              control={form.control}
              name="longitude"
              render={({ field: lng }) => (
                <div>
                  <p className="mb-1.5 text-sm font-medium">Position — tap the map</p>
                  <Suspense fallback={<Skeleton className="h-64" />}>
                    <MapPicker
                      lat={lat.value}
                      lng={lng.value}
                      center={center}
                      onPick={(a, b) => {
                        lat.onChange(a);
                        lng.onChange(b);
                        form.clearErrors(["latitude", "longitude"]);
                      }}
                    />
                  </Suspense>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Input aria-label="Latitude" placeholder="Latitude" inputMode="decimal" value={lat.value ?? ""} onChange={(e) => lat.onChange(e.target.value === "" ? undefined : Number(e.target.value))} aria-invalid={!!errors.latitude} />
                    <Input aria-label="Longitude" placeholder="Longitude" inputMode="decimal" value={lng.value ?? ""} onChange={(e) => lng.onChange(e.target.value === "" ? undefined : Number(e.target.value))} aria-invalid={!!errors.longitude} />
                  </div>
                  {(errors.latitude || errors.longitude) && <p className="mt-1.5 text-sm font-medium text-poor">Pick the site's position on the map.</p>}
                </div>
              )}
            />
          )}
        />
      </form>
    </Dialog>
  );
}

function QrDialog({ site, onClose }: { site: Site | null; onClose: () => void }) {
  const client = useQueryClient();
  const regen = useMutation({
    mutationFn: () => api(`/sites/${site?.site_id}/qr/regenerate`, { method: "POST" }),
    onSuccess: () => {
      toast.success("QR regenerated with the current app URL");
      client.invalidateQueries({ queryKey: ["sites"] });
    },
  });
  return (
    <Dialog open={!!site} onOpenChange={(o) => !o && onClose()} title={site ? `QR for ${site.site_id}` : "QR"} description={site?.log_url}>
      {site && (
        <div className="text-center">
          <motion.img
            initial={{ scale: 0.8, opacity: 0, rotate: -4 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            src={qrUrl(site.site_id, "svg")}
            alt={`QR code for ${site.site_id}`}
            className="mx-auto size-64 rounded-2xl bg-white p-3"
          />
          <p className="mt-3 font-display text-xl font-bold">{site.site_id}</p>
          <p className="text-muted">{site.site_name}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button asChild>
              <a href={qrUrl(site.site_id, "png", true)} download>
                <Download /> PNG
              </a>
            </Button>
            <Button asChild variant="secondary">
              <a href={qrUrl(site.site_id, "svg", true)} download>
                <Download /> SVG
              </a>
            </Button>
            <Button variant="ghost" loading={regen.isPending} onClick={() => regen.mutate()}>
              Regenerate stored QR
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

