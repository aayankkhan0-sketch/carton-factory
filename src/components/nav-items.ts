import {
  LayoutDashboard,
  Users,
  Calculator,
  ClipboardList,
  Factory,
  ClipboardCheck,
  Boxes,
  Disc,
  Truck,
  Wallet,
  Receipt,
  BookOpen,
  FileText,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  mobilePrimary?: boolean;
};

export const navItems: NavItem[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard, mobilePrimary: true },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Quotations", href: "/quotations", icon: Calculator },
  { label: "Orders", href: "/orders", icon: ClipboardList, mobilePrimary: true },
  { label: "Production", href: "/production", icon: Factory, mobilePrimary: true },
  { label: "Challans", href: "/challans", icon: ClipboardCheck },
  { label: "Inventory", href: "/inventory", icon: Boxes, mobilePrimary: true },
  { label: "Rolls", href: "/rolls", icon: Disc },
  { label: "Suppliers", href: "/suppliers", icon: Truck },
  { label: "Payments", href: "/payments", icon: Wallet },
  { label: "Expenses", href: "/expenses", icon: Receipt },
  { label: "Daily Hisab", href: "/daily", icon: BookOpen },
  { label: "Reports", href: "/reports", icon: FileText },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}
