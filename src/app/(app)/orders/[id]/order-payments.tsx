import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents, toCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { METHOD_LABELS } from "@/lib/payments";

type Props = {
  orderId: string;
  totalCents: number;
  cancelled: boolean;
};

export async function OrderPayments({ orderId, totalCents, cancelled }: Props) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "payments.view")) return null;

  const payments = await prisma.payment.findMany({
    where: { orderId, factoryId: user.factoryId },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
    include: { createdBy: { select: { fullName: true } } },
  });

  const paidCents = payments
    .filter((p) => !p.voidedAt)
    .reduce((sum, p) => sum + toCents(p.amount.toString()), 0);
  const balanceCents = totalCents - paidCents;
  const canRecord = can(user.role, "payments.create") && !cancelled && balanceCents > 0;

  return (
    <section className="rounded-xl border bg-white p-4">
      <h2 className="mb-3 text-lg font-bold">Payments</h2>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <p className="text-sm text-gray-500">Order total</p>
          <p className="font-bold">{formatCents(totalCents)}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500">Paid</p>
          <p className="font-bold">{formatCents(paidCents)}</p>
        </div>
        <div>
          <p className="text-sm text-gray-500">Balance</p>
          {cancelled ? (
            <p className="font-bold text-gray-500">Cancelled</p>
          ) : balanceCents > 0 ? (
            <p className="font-bold text-red-700">{formatCents(balanceCents)}</p>
          ) : balanceCents === 0 ? (
            <p className="font-bold text-green-700">Fully paid</p>
          ) : (
            <p className="font-bold text-orange-700">Overpaid {formatCents(-balanceCents)}</p>
          )}
        </div>
      </div>

      {cancelled && paidCents > 0 && (
        <p className="mt-3 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
          This order was cancelled, but {formatCents(paidCents)} was received for it. That money
          counts as the customer&apos;s credit.
        </p>
      )}

      {canRecord && (
        <Link
          href={`/payments/new?order=${orderId}`}
          className="mt-4 inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Record Payment
        </Link>
      )}

      {payments.length > 0 && (
        <div className="mt-4 space-y-3">
          {payments.map((p) => {
            const voided = !!p.voidedAt;
            return (
              <div
                key={p.id}
                className={`border-t pt-3 ${voided ? "text-gray-400 line-through" : ""}`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold">{formatCents(toCents(p.amount.toString()))}</p>
                  <p className="text-sm">{formatDate(p.paymentDate)}</p>
                </div>
                <p className="text-sm">
                  {METHOD_LABELS[p.method]}
                  {p.referenceNo ? ` · Ref: ${p.referenceNo}` : ""} · {p.createdBy.fullName}
                  {voided ? " · VOIDED" : ""}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

