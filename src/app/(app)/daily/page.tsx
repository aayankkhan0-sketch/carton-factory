import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents, toCents } from "@/lib/money";
import { dateKey, formatDate, todayInKarachi } from "@/lib/dates";
import { PAYMENT_METHODS, METHOD_LABELS } from "@/lib/payments";
import { addDays } from "@/lib/reports";
import { getDayLines, getCashFlow, getDayBusiness } from "@/lib/daily";
import { PrintButton } from "../reports/print-button";
import { setOpeningCash } from "./actions";
import { OpeningCashForm } from "./opening-cash-form";

type SearchParams = Promise<{ date?: string }>;

function validDate(value?: string): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : null;
}

async function DailyContent({ searchParams }: { searchParams: SearchParams }) {
  const { date: dateParam } = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "finance.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view the daily hisab.
      </p>
    );
  }

  const today = todayInKarachi();
  const requested = validDate(dateParam) ?? today;
  const date = requested > today ? today : requested;
  const factory = user.factory;

  const openingSet = factory.cashOpeningBalance !== null && factory.cashOpeningDate !== null;
  const openingDateKey = factory.cashOpeningDate ? dateKey(factory.cashOpeningDate) : null;
  const openingAmountCents = factory.cashOpeningBalance
    ? toCents(factory.cashOpeningBalance.toString())
    : 0;

  // Cash at the start of the chosen day = the opening amount + cash movements before this day.
  let startCents: number | null = null;
  if (openingSet && openingDateKey && openingDateKey <= date) {
    const before = addDays(date, -1);
    const earlier =
      openingDateKey <= before
        ? await getCashFlow(user.factoryId, openingDateKey, before)
        : { inCents: 0, outCents: 0 };
    startCents = openingAmountCents + earlier.inCents - earlier.outCents;
  }

  const lines = await getDayLines(user.factoryId, date);
  const business = await getDayBusiness(user.factoryId, date);

  const inLines = lines.filter((l) => l.direction === "in");
  const outLines = lines.filter((l) => l.direction === "out");
  const sum = (items: typeof lines) => items.reduce((s, l) => s + l.amountCents, 0);

  const cashIn = sum(inLines.filter((l) => l.method === "CASH"));
  const cashOut = sum(outLines.filter((l) => l.method === "CASH"));
  const endCents = startCents === null ? null : startCents + cashIn - cashOut;

  const totalIn = sum(inLines);
  const totalOut = sum(outLines);

  const methodRows = PAYMENT_METHODS.map((method) => ({
    method,
    inCents: sum(inLines.filter((l) => l.method === method)),
    outCents: sum(outLines.filter((l) => l.method === method)),
  })).filter((r) => r.inCents > 0 || r.outCents > 0);

  const prev = addDays(date, -1);
  const next = addDays(date, 1);
  const isToday = date === today;

  const dateText = new Date(date + "T00:00:00.000Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const contact = [factory.address, factory.phone].filter(Boolean).join(" · ");

  const renderLines = (items: typeof lines, tone: string) =>
    items.length === 0 ? (
      <p className="text-gray-500">Nothing recorded.</p>
    ) : (
      <div className="space-y-3">
        {items.map((l) => (
          <div
            key={l.key}
            className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
          >
            <div>
              <p className="font-semibold">
                {l.href ? (
                  <Link href={l.href} className="underline">
                    {l.title}
                  </Link>
                ) : (
                  l.title
                )}
              </p>
              <p className="text-sm text-gray-600">
                {METHOD_LABELS[l.method]} · {l.detail}
              </p>
            </div>
            <p className={`whitespace-nowrap font-bold ${tone}`}>{formatCents(l.amountCents)}</p>
          </div>
        ))}
      </div>
    );

  return (
    <div className="space-y-6">
      <div>
        {factory.name && <p className="text-lg font-bold">{factory.name}</p>}
        {contact && <p className="text-sm text-gray-600">{contact}</p>}
        <h1 className="mt-1 text-2xl font-bold">Daily Hisab</h1>
        <p className="text-gray-600">{dateText}</p>
      </div>

      <div className="no-print flex flex-wrap items-center gap-2">
        <Link
          href={`/daily?date=${prev}`}
          className="inline-flex h-11 items-center rounded-md border px-4 text-base font-medium hover:bg-gray-100"
        >
          ← Previous day
        </Link>
        <form action="/daily" className="flex items-center gap-2">
          <input
            type="date"
            name="date"
            defaultValue={date}
            max={today}
            className="h-11 rounded-md border border-input bg-transparent px-3 text-base"
          />
          <button
            type="submit"
            className="inline-flex h-11 items-center rounded-md bg-blue-600 px-4 text-base font-medium text-white hover:bg-blue-700"
          >
            Show
          </button>
        </form>
        {!isToday && (
          <>
            <Link
              href={`/daily?date=${next}`}
              className="inline-flex h-11 items-center rounded-md border px-4 text-base font-medium hover:bg-gray-100"
            >
              Next day →
            </Link>
            <Link href="/daily" className="text-sm text-gray-600 underline">
              Today
            </Link>
          </>
        )}
        <PrintButton />
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Cash in hand</h2>
        {startCents === null ? (
          <p className="text-gray-600">
            {openingSet && openingDateKey
              ? `The cash balance starts on ${formatDate(
                  factory.cashOpeningDate as Date
                )}. Choose that day or a later one to see it.`
              : "Set your opening cash below to see the running cash balance."}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-sm text-gray-500">Start of day</p>
              <p className="text-lg font-bold">{formatCents(startCents)}</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-sm text-gray-500">Cash in</p>
              <p className="text-lg font-bold text-green-700">+ {formatCents(cashIn)}</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-sm text-gray-500">Cash out</p>
              <p className="text-lg font-bold text-red-700">− {formatCents(cashOut)}</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-3">
              <p className="text-sm text-gray-500">End of day</p>
              <p className="text-lg font-bold">{formatCents(endCents ?? 0)}</p>
            </div>
          </div>
        )}
        {endCents !== null && endCents < 0 && (
          <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
            The cash balance is below zero. Something may be missing or the opening cash may need
            updating.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-white p-4">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold">Money in</h2>
            <p className="text-lg font-bold text-green-700">{formatCents(totalIn)}</p>
          </div>
          {renderLines(inLines, "text-green-700")}
        </section>

        <section className="rounded-xl border bg-white p-4">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold">Money out</h2>
            <p className="text-lg font-bold text-red-700">{formatCents(totalOut)}</p>
          </div>
          {renderLines(outLines, "text-red-700")}
        </section>
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">By payment method</h2>
        {methodRows.length === 0 ? (
          <p className="text-gray-500">No money moved on this day.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Method</th>
                  <th className="px-2 py-2 text-right font-medium">In</th>
                  <th className="px-2 py-2 text-right font-medium">Out</th>
                  <th className="px-2 py-2 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {methodRows.map((r) => {
                  const net = r.inCents - r.outCents;
                  return (
                    <tr key={r.method} className="border-b last:border-0">
                      <td className="px-2 py-2">{METHOD_LABELS[r.method]}</td>
                      <td className="px-2 py-2 text-right text-green-700">
                        {r.inCents > 0 ? formatCents(r.inCents) : "—"}
                      </td>
                      <td className="px-2 py-2 text-right text-red-700">
                        {r.outCents > 0 ? formatCents(r.outCents) : "—"}
                      </td>
                      <td
                        className={`px-2 py-2 text-right font-semibold ${
                          net < 0 ? "text-red-700" : ""
                        }`}
                      >
                        {net < 0 ? "−" : ""}
                        {formatCents(Math.abs(net))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="px-2 py-2">Total</td>
                  <td className="px-2 py-2 text-right">{formatCents(totalIn)}</td>
                  <td className="px-2 py-2 text-right">{formatCents(totalOut)}</td>
                  <td className="px-2 py-2 text-right">
                    {totalIn - totalOut < 0 ? "−" : ""}
                    {formatCents(Math.abs(totalIn - totalOut))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="mt-2 text-sm text-gray-500">
          Only the Cash row affects the cash in hand. Bank transfers, cheques and other payments do
          not go through the drawer.
        </p>
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Business today</h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-sm text-gray-500">Orders created</dt>
            <dd className="text-lg font-bold">
              {business.ordersCount}
              {business.ordersCount > 0 && (
                <span className="block text-sm font-normal text-gray-600">
                  worth {formatCents(business.salesCents)}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Deliveries made</dt>
            <dd className="text-lg font-bold">
              {business.deliveriesCount}
              {business.deliveriesCount > 0 && (
                <span className="block text-sm font-normal text-gray-600">
                  {business.boxesDelivered.toLocaleString("en-US")} boxes
                </span>
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-sm text-gray-500">Bought on credit (added to supplier khatas)</dt>
            <dd className="text-lg font-bold">{formatCents(business.creditCents)}</dd>
          </div>
        </dl>
      </section>

      <section className="no-print rounded-xl border bg-white p-4">
        <h2 className="mb-1 text-lg font-bold">Opening cash</h2>
        <p className="mb-3 text-sm text-gray-600">
          {openingSet && factory.cashOpeningDate
            ? `Currently set to ${formatCents(openingAmountCents)} at the start of ${formatDate(
                factory.cashOpeningDate
              )}. `
            : "Not set yet. "}
          Count the cash in the drawer and enter it here. The software then keeps the running
          balance for you. If the real drawer ever differs, count again and save a new amount. It
          replaces the old one.
        </p>
        <OpeningCashForm
          action={setOpeningCash}
          defaultDate={today}
          maxDate={today}
          defaultAmount=""
        />
      </section>
    </div>
  );
}

export default function DailyPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading daily hisab...</p>}>
      <DailyContent searchParams={searchParams} />
    </Suspense>
  );
}
