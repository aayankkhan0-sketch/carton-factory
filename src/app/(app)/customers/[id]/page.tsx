import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatPKR } from "@/lib/money";
import { archiveCustomer, restoreCustomer } from "../actions";
import { ArchiveButton } from "../archive-button";

async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  const customer = await prisma.customer.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!customer) notFound();

  const canEdit = can(user.role, "customers.edit");
  const canArchive = can(user.role, "customers.archive");
  const canSeeMoney = can(user.role, "finance.view");

  const stat = (label: string, value: string) => (
    <div key={label} className="rounded-xl border bg-white p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/customers" className="text-sm text-gray-600 underline">
          ← Back to Customers
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{customer.name}</h1>
          {customer.archivedAt && (
            <span className="rounded-full bg-gray-200 px-3 py-1 text-sm font-medium text-gray-700">
              Archived
            </span>
          )}
        </div>
        {customer.companyName && (
          <p className="text-gray-600">{customer.companyName}</p>
        )}
      </div>

      {(canEdit || canArchive) && (
        <div className="flex flex-wrap gap-3">
          {canEdit && (
            <Link
              href={`/customers/${customer.id}/edit`}
              className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
            >
              Edit
            </Link>
          )}
          {canArchive && !customer.archivedAt && (
            <ArchiveButton action={archiveCustomer.bind(null, customer.id)} />
          )}
          {canArchive && customer.archivedAt && (
            <form action={restoreCustomer.bind(null, customer.id)}>
              <button
                type="submit"
                className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
              >
                Restore Customer
              </button>
            </form>
          )}
        </div>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Details</h2>
        <dl className="space-y-3 text-base">
          <div>
            <dt className="text-sm text-gray-500">Phone</dt>
            <dd>
              {customer.phone ? (
                <a href={`tel:${customer.phone}`} className="text-blue-700 underline">
                  {customer.phone}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">WhatsApp</dt>
            <dd>{customer.whatsapp ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Address</dt>
            <dd className="whitespace-pre-line">{customer.address ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Notes</dt>
            <dd className="whitespace-pre-line">{customer.notes ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Date added</dt>
            <dd>
              {customer.createdAt.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stat("Total Orders", "0")}
        {canSeeMoney && stat("Total Sales", formatPKR(0))}
        {canSeeMoney && stat("Total Paid", formatPKR(0))}
        {canSeeMoney && stat("Outstanding", formatPKR(0))}
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-2 text-lg font-bold">Order History</h2>
        <p className="text-gray-500">No orders yet.</p>
      </section>

      {canSeeMoney && (
        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-2 text-lg font-bold">Payment History</h2>
          <p className="text-gray-500">No payments yet.</p>
        </section>
      )}
    </div>
  );
}

export default function CustomerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading customer...</p>}>
      <Profile params={params} />
    </Suspense>
  );
}

