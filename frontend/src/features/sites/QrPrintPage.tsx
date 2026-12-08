/** Styled A4 sheet of every active site's QR (6 per page): site ID + name + "Scan to report". */
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "react-router";
import { LogoMark } from "@/components/Logo";
import { SiteTypeIcon } from "@/components/SiteTypeIcon";
import { Button } from "@/components/ui/button";
import { PageHeader, Skeleton } from "@/components/ui/primitives";
import { api, qrUrl } from "@/lib/api";
import { qk } from "@/lib/queryClient";
import type { Site } from "@/lib/types";

export default function QrPrintPage() {
  const sites = useQuery({ queryKey: qk.sites(), queryFn: () => api<{ items: Site[] }>("/sites") });
  const items = sites.data?.items ?? [];
  const pages: Site[][] = [];
  for (let i = 0; i < items.length; i += 6) pages.push(items.slice(i, i + 6));

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Admin"
          title="Print QR sheet"
          description={`${items.length} active sites · 6 per A4 page. Laminate and fix one at each site.`}
          actions={
            <>
              <Button asChild variant="ghost">
                <Link to="/admin/sites">
                  <ArrowLeft /> Back
                </Link>
              </Button>
              <Button onClick={() => window.print()} disabled={!items.length}>
                <Printer /> Print / Save as PDF
              </Button>
            </>
          }
        />
      </div>
      {sites.isPending && <Skeleton className="h-[600px]" />}
      <div className="space-y-6 print:space-y-0">
        {pages.map((page, p) => (
          <section
            key={p}
            className="print-break mx-auto grid aspect-[210/297] w-full max-w-[794px] grid-cols-2 grid-rows-3 gap-4 rounded-2xl bg-white p-6 text-[#04111f] shadow-xl print:max-w-none print:rounded-none print:p-0 print:shadow-none"
          >
            {page.map((s) => (
              <article key={s.site_id} className="print-avoid flex flex-col items-center justify-between rounded-2xl border-2 border-[#0e7490] p-4 text-center">
                <div className="flex w-full items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <LogoMark className="size-6" />
                    <span className="font-display text-sm font-bold">AquaTrace</span>
                  </div>
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#0e7490]">
                    <SiteTypeIcon type={s.site_type} className="size-4" /> {s.site_type}
                  </span>
                </div>
                <img src={qrUrl(s.site_id, "svg")} alt={`QR ${s.site_id}`} className="my-1 aspect-square w-[58%]" />
                <div>
                  <p className="font-display text-3xl font-bold leading-none tracking-tight">{s.site_id}</p>
                  <p className="mt-1 line-clamp-1 text-sm font-medium">{s.site_name}</p>
                  <p className="mt-2 rounded-full bg-[#04111f] px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-[#67e8f9]">Scan to report</p>
                </div>
              </article>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
