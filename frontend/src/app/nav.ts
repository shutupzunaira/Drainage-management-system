import {
  ClipboardList,
  FileBarChart,
  House,
  Info,
  LayoutDashboard,
  Map,
  MapPin,
  ScanLine,
  Users,
  Wrench,
} from "lucide-react";
import type { Role } from "@/lib/types";

export interface NavItem {
  to: string;
  label: string;
  icon: typeof House;
  roles: Role[];
  mobile?: boolean;
}

export const NAV: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["Admin"], mobile: true },
  { to: "/complaints", label: "Complaints", icon: ClipboardList, roles: ["Admin"], mobile: true },
  { to: "/home", label: "Home", icon: House, roles: ["Student"], mobile: true },
  { to: "/tasks", label: "My Tasks", icon: Wrench, roles: ["Staff"], mobile: true },
  { to: "/scan", label: "Scan QR", icon: ScanLine, roles: ["Student", "Staff", "Admin"], mobile: true },
  { to: "/map", label: "Live map", icon: Map, roles: ["Student", "Staff", "Admin"], mobile: true },
  { to: "/admin/sites", label: "Sites & QR", icon: MapPin, roles: ["Admin"] },
  { to: "/reports", label: "Reports", icon: FileBarChart, roles: ["Admin"] },
  { to: "/admin/users", label: "Users", icon: Users, roles: ["Admin"] },
  { to: "/home", label: "My logs", icon: House, roles: ["Staff", "Admin"] },
  { to: "/about", label: "About", icon: Info, roles: ["Student", "Staff", "Admin"] },
];

export function navFor(role: Role) {
  return NAV.filter((n) => n.roles.includes(role));
}
