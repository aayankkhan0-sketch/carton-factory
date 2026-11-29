"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { navItems, isActive } from "@/components/nav-items";
import { logout } from "@/app/login/actions";
import { cn } from "@/lib/utils";

export function Sidebar({ factoryName }: { factoryName: string }) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-white md:flex">
      <div className="border-b px-6 py-5">
        <p className="text-lg font-bold leading-tight">{factoryName}</p>
        <p className="text-sm text-gray-500">Management System</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium",
              isActive(pathname, item.href)
                ? "bg-blue-600 text-white"
                : "text-gray-700 hover:bg-gray-100"
            )}
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </Link>
        ))}
      </nav>
      <form action={logout} className="border-t p-3">
        <button
          type="submit"
          className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-base font-medium text-gray-700 hover:bg-gray-100"
        >
          <LogOut className="h-5 w-5" />
          Log out
        </button>
      </form>
    </aside>
  );
}
