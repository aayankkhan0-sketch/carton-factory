import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type SearchParams = Promise<{ q?: string; archived?: string }>;

async function CustomerList({ searchParams }: { searchParams: SearchParams }) {
  const { q, archived } = await searchParams;
  const query = (q ?? "").trim();
  const showArchived = archived === "1";

  const user = await getCurrentUser();
  if (!user) return null;

  const customers = await prisma.customer.findMany({
    where: {
      factoryId: user.factoryId,
      archivedAt: showArchived ? { not: null } : null,
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { companyName: { contains: query, mode: "insensitive" } },
              { phone: { contains: query } },
              { whatsapp: { contains: query } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 200,
  });

  return (
    <div className="space-y-4">
      <form action="/customers" className="flex flex-wrap gap-2">
        {showArchived && <input type="hidden" name="archived" value="1" />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search name, company or phone"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href={showArchived ? "/customers?archived=1" : "/customers"}
            className="inline-flex h-11 items-center px-3 text-sm text-gray-600 underline"
          >
            Clear
          </Link>
        )}
      </form>

      <div className="flex items-center justify-between text-sm text-gray-500">
        <p>
          {customers.length} {showArchived ? "archived " : ""}customer
          {customers.length === 1 ? "" : "s"}
          {query ? ` matching "${query}"` : ""}
        </p>
        <Link
          href={showArchived ? "/customers" : "/customers?archived=1"}
          className="underline"
        >
          {showArchived ? "Show active customers" : "Show archived customers"}
        </Link>
      </div>

      {customers.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query
            ? "No customers found. Try a different search."
            : showArchived
            ? "No archived customers."
            : "No customers yet. Click Add Customer to create your first one."}
        </div>
      ) : (
        <div className="space-y-3">
          {customers.map((c) => (
            <Link
              key={c.id}
              href={`/customers/${c.id}`}
              className="block rounded-xl border bg-white p-4 hover:border-blue-600"
            >
              <p className="text-lg font-semibold">{c.name}</p>
              {c.companyName && <p className="text-gray-600">{c.companyName}</p>}
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
                {c.phone && <span>Phone: {c.phone}</span>}
                {c.whatsapp && <span>WhatsApp: {c.whatsapp}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CustomersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Customers</h1>
        <Link
          href="/customers/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Add Customer
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading customers...</p>}>
        <CustomerList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

