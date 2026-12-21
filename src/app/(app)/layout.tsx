import { Suspense } from "react";
import { SidebarWithName } from "@/components/sidebar-with-name";
import { MobileNav } from "@/components/mobile-nav";
import { UserBadge } from "@/components/user-badge";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gray-50">

      <Suspense fallback={<div className="hidden md:block" />}>
        <SidebarWithName />
      </Suspense>

      <div className="md:pl-64">

        <div className="no-print flex justify-end border-b bg-white px-4 py-2 text-sm md:px-8">
          <Suspense fallback={<span>Loading...</span>}>
            <UserBadge />
          </Suspense>
        </div>

        <main className="p-4 pb-24 md:p-8">
          {children}
        </main>

      </div>

      <Suspense fallback={null}>
        <MobileNav />
      </Suspense>

    </div>
  );
}
