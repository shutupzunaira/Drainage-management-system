import { CircleDot, CloudRain, Droplets, Fish, Waves, Container } from "lucide-react";
import type { SiteType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<SiteType, typeof Waves> = {
  "Open drain": Waves,
  "Storm water drain": CloudRain,
  Manhole: CircleDot,
  Sump: Container,
  "Rainwater pit": Droplets,
  Pond: Fish,
};

export function SiteTypeIcon({ type, className }: { type: SiteType | null | undefined; className?: string }) {
  const Icon = (type && ICONS[type]) || Droplets;
  return <Icon className={cn("size-5", className)} aria-hidden />;
}

export function SiteTypeTile({ type, className }: { type: SiteType | null | undefined; className?: string }) {
  return (
    <div className={cn("grid size-12 shrink-0 place-items-center rounded-2xl bg-aqua-gradient text-[#03222b] shadow-lg shadow-cyan-500/20", className)}>
      <SiteTypeIcon type={type} className="size-6" />
    </div>
  );
}
