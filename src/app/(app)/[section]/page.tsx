import { notFound } from "next/navigation";
import { navItems } from "@/components/nav-items";
export const instant = false;

export default async function SectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const item = navItems.find((i) => i.href === `/${section}`);
  if (!item) notFound();

  return (
    <div>
      <h1 className="text-2xl font-bold">{item.label}</h1>
      <p className="mt-2 text-gray-500">This section is coming soon.</p>
    </div>
  );
}

