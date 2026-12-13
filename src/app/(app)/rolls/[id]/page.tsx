import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { RollBadge } from "@/components/roll-badge";
import { formatRollNumber, summarizeRoll } from "@/lib/rolls";
import { formatOrderNumber } from "@/lib/orders";
import { formatDate } from "@/lib/dates";
import { formatCents, toCents } from "@/lib/money";
import { voidRoll, voidRollUsage } from "../actions";
import { VoidButton } from "../roll-forms";

function kg(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " kg";
}

async function RollDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view rolls.
      </p>
    );
  }

  const roll = await prisma.roll.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      item: { select: { id: true, name: true } },
      stockIn: {
        include: {
          createdBy: { select: { fullName: true } },
          voidedBy: { select: { fullName: true } },
        },
      },
      usages: {
        include: {
          transaction: {
            include: {
              createdBy: { select: { fullName: true } },
              voidedBy: { select: { fullName: true } },
              order: {
                select: { id: true, orderNumber: true, customer: { select: { name: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!roll) notFound();

  const summary = summarizeRoll(roll);
  const canCosts = can(user.role, "inventory.viewCosts");
  const canVoid = can(user.role, "inventory.void");
  const canUse = can(user.role, "inventory.stockOut") && summary.status !== "VOIDED" && summary.remainingKg > 0;
  const hasActiveUsage = roll.usages.some((u) => !u.transaction.voidedAt);

  const usages = [...roll.usages].sort(
    (a, b) =>
      b.transaction.txDate.getTime() - a.transaction.txDate.getTime() ||
      b.createdAt.getTime() - a.createdAt.getTime()
  );

  const unitCostCents = roll.stockIn.unitCost ? toCents(roll.stockIn.unitCost.toString()) : null;
  const totalCostCents =
    unitCostCents !== null ? Math.round(summary.totalKg * unitCostCents) : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/rolls" className="text-sm text-gray-600 underline">
          ← Back to Rolls
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{formatRollNumber(roll.rollNumber)}</h1>
          <RollBadge status={summary.status} />
        </div>
        <p className="text-lg text-gray-700">{roll.item.name}</p>
      </div>

      {canUse && (
        <Link
          href={`/rolls/${roll.id}/use`}
          className="inline-flex h-12 items-center rounded-md bg-blue-600 px-6 text-base font-medium text-white hover:bg-blue-700"
        >
          Use this roll
        </Link>
      )}

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Weight</p>
          <p className="mt-1 text-lg font-bold md:text-xl">{kg(summary.totalKg)}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Used</p>
          <p className="mt-1 text-lg font-bold md:text-xl">{kg(summary.usedKg)}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Left</p>
          <p className="mt-1 text-lg font-bold md:text-xl">{kg(summary.remainingKg)}</p>
        </div>
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Where it came from</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-gray-500">Supplier</dt>
            <dd>
              {roll.stockIn.supplierId ? (
                <Link href={`/suppliers/${roll.stockIn.supplierId}`} className="underline">
                  {roll.stockIn.supplierName}
                </Link>
              ) : (
                roll.stockIn.supplierName ?? "No supplier account"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Date received</dt>
            <dd>{formatDate(roll.stockIn.txDate)}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Mill / manufacturer</dt>
            <dd>{roll.millName ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Mill&apos;s roll number</dt>
            <dd>{roll.millRollNo ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Quality / GSM</dt>
            <dd>{roll.quality ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Width</dt>
            <dd>{roll.widthInches.toString()} inches</dd>
          </div>
          {canCosts && (
            <div className="sm:col-span-2">
              <dt className="text-sm text-gray-500">Cost</dt>
              <dd>
                {unitCostCents !== null && totalCostCents !== null
                  ? `${formatCents(unitCostCents)} per kg · Total ${formatCents(totalCostCents)}`
                  : "Not recorded"}
              </dd>
            </div>
          )}
        </dl>
        <p className="mt-3 text-sm text-gray-500">Registered by {roll.stockIn.createdBy.fullName}</p>
        {roll.stockIn.voidedAt && (
          <p className="mt-1 text-sm font-medium text-red-700">
            Voided by {roll.stockIn.voidedBy?.fullName ?? "Owner"}
            {roll.stockIn.voidReason ? `: ${roll.stockIn.voidReason}` : ""}
          </p>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Where it was used</h2>
        {usages.length === 0 ? (
          <p className="text-gray-500">This roll has not been used yet.</p>
        ) : (
          <div className="space-y-4">
            {usages.map((u) => {
              const t = u.transaction;
              const voided = !!t.voidedAt;
              const weight = Math.abs(Number(t.quantityChange.toString()));
              return (
                <div key={u.id} className="border-b pb-4 last:border-0 last:pb-0">
                  <div className={voided ? "text-gray-400 line-through" : ""}>
                    <p className="font-semibold">
                      {kg(weight)} · {formatDate(t.txDate)}
                    </p>
                    <p className="text-sm">
                      {t.order ? (
                        <>
                          Used for{" "}
                          <Link href={`/orders/${t.order.id}`} className="underline">
                            {formatOrderNumber(t.order.orderNumber)}
                          </Link>{" "}
                          · {t.order.customer.name}
                        </>
                      ) : (
                        "Not linked to an order"
                      )}
                    </p>
                  </div>
                  <p className="text-sm text-gray-500">Recorded by {t.createdBy.fullName}</p>
                  {voided ? (
                    <p className="text-sm font-medium text-red-700">
                      Voided by {t.voidedBy?.fullName ?? "Owner"}
                      {t.voidReason ? `: ${t.voidReason}` : ""}
                    </p>
                  ) : (
                    canVoid && (
                      <VoidButton action={voidRollUsage.bind(null, u.id)} label="Void this use" />
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {canVoid && summary.status !== "VOIDED" && (
        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-2 text-lg font-bold">Registered by mistake?</h2>
          {hasActiveUsage ? (
            <p className="text-sm text-gray-600">
              This roll has been used. Void its uses first, then you can void the roll.
            </p>
          ) : (
            <VoidButton action={voidRoll.bind(null, roll.id)} label="Void this roll" />
          )}
        </section>
      )}
    </div>
  );
}

export default function RollDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading roll...</p>}>
      <RollDetail params={params} />
    </Suspense>
  );
}
