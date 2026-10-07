"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis, LogOut } from "lucide-react";
import { navItems, isActive } from "@/components/nav-items";
import { logout } from "@/app/login/actions";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = navItems.filter((item) => item.mobilePrimary);

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-white md:hidden">
        <div className="grid grid-cols-5">
          {primary.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 py-2 text-xs font-medium",
                isActive(pathname, item.href) ? "text-blue-600" : "text-gray-600"
              )}
            >
              <item.icon className="h-6 w-6" />
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex flex-col items-center gap-1 py-2 text-xs font-medium text-gray-600"
          >
            <Ellipsis className="h-6 w-6" />
            More
          </button>
        </div>
      </nav>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
        >
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="mb-3 text-lg font-bold">Menu</p>
            <div className="grid grid-cols-3 gap-3">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-3 text-sm font-medium",
                    isActive(pathname, item.href)
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "text-gray-700"
                  )}
                >
                  <item.icon className="h-6 w-6" />
                  {item.label}
                </Link>
              ))}
            </div>
            <form action={logout} className="mt-4">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl border p-3 text-base font-medium text-red-700"
              >
                <LogOut className="h-5 w-5" />
                Log out
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

