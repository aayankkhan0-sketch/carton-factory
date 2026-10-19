import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { METHOD_LABELS } from "@/lib/payments";
import { formatCents, toCents } from "@/lib/money";
import { todayInKarachi, toDateOnly, formatDate } from "@/lib/dates";
import { voidExpense } from "./actions";
import { VoidExpense } from "./void-expense";

type SearchParams = Promise<{
  q?: string;
  category?: string;
  from?: string;
  to?: string;
  voided?: string;
}>;

function validDate(value?: string): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : null;
}

async function ExpenseList({ searchParams }: { searchParams: SearchParams }) {
  const { q, category, from, to, voided } = await searchParams;
  const query = (q ?? "").trim();
  const showVoided = voided === "1";
  const fromDate = validDate(from);
  const toDate = validDate(to);
  const categoryFilter = category && z.uuid().safeParse(category).success ? category : "";

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "expenses.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view expenses.
      </p>
    );
  }

  const canVoid = can(user.role, "expenses.void");
  const today = todayInKarachi();
  const monthStart = today.slice(0, 8) + "01";

  const categories = await prisma.expenseCategory.findMany({
    where: { factoryId: user.factoryId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, archivedAt: true },
  });
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const base: Prisma.ExpenseWhereInput = { factoryId: user.factoryId };
  if (categoryFilter) base.categoryId = categoryFilter;
  if (fromDate || toDate) {
    base.expenseDate = {
      ...(fromDate ? { gte: toDateOnly(fromDate) } : {}),
      ...(toDate ? { lte: toDateOnly(toDate) } : {}),
    };
  }
  if (query) {
    base.OR = [
      { description: { contains: query, mode: "insensitive" } },
      { notes: { contains: query, mode: "insensitive" } },
    ];
  }

  const listWhere: Prisma.ExpenseWhereInput = showVoided ? base : { ...base, voidedAt: null };

  const expenses = await prisma.expense.findMany({
    where: listWhere,
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      category: { select: { name: true } },
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
    },
  });

  const listSum = await prisma.expense.aggregate({
    where: { ...base, voidedAt: null },
    _sum: { amount: true },
  });
  const todaySum = await prisma.expense.aggregate({
    where: { factoryId: user.factoryId, voidedAt: null, expenseDate: toDateOnly(today) },
    _sum: { amount: true },
  });
  const monthSum = await prisma.expense.aggregate({
    where: {
      factoryId: user.factoryId,
      voidedAt: null,
      expenseDate: { gte: toDateOnly(monthStart), lte: toDateOnly(today) },
    },
    _sum: { amount: true },
  });
  const breakdownRows = await prisma.expense.groupBy({
    by: ["categoryId"],
    where: {
      factoryId: user.factoryId,
      voidedAt: null,
      expenseDate: { gte: toDateOnly(monthStart), lte: toDateOnly(today) },
    },
    _sum: { amount: true },
  });

  const listCents = toCents(listSum._sum.amount?.toString() ?? "0");
  const todayCents = toCents(todaySum._sum.amount?.toString() ?? "0");
  const monthCents = toCents(monthSum._sum.amount?.toString() ?? "0");

  const breakdown = breakdownRows
    .map((row) => ({
      name: categoryName.get(row.categoryId) ?? "Other",
      cents: toCents(row._sum.amount?.toString() ?? "0"),
    }))
    .filter((row) => row.cents > 0)
    .sort((a, b) => b.cents - a.cents);

  const filtersOn = !!(query || categoryFilter || fromDate || toDate);

  const voidedHref = (nextVoided: boolean) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (categoryFilter) params.set("category", categoryFilter);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (nextVoided) params.set("voided", "1");
    const text = params.toString();
    return text ? `/expenses?${text}` : "/expenses";
  };

  const monthName = new Date(monthStart + "T00:00:00.000Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Spent today</p>
          <p className="mt-1 text-xl font-bold">{formatCents(todayCents)}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Spent this month</p>
          <p className="mt-1 text-xl font-bold">{formatCents(monthCents)}</p>
        </div>
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">{monthName} by category</h2>
        {breakdown.length === 0 ? (
          <p className="text-gray-500">No expenses recorded this month.</p>
        ) : (
          <div className="space-y-2">
            {breakdown.map((row) => (
              <div key={row.name} className="flex items-baseline justify-between gap-3">
                <span>{row.name}</span>
                <span className="font-semibold">
                  {formatCents(row.cents)}{" "}
                  <span className="text-sm font-normal text-gray-500">
                    ({Math.round((row.cents / monthCents) * 100)}%)
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <form action="/expenses" className="space-y-3 rounded-xl border bg-white p-4">
        {showVoided && <input type="hidden" name="voided" value="1" />}
        <div className="flex flex-wrap gap-2">
          <Input
            name="q"
            defaultValue={query}
            placeholder="Search description or notes"
            className="h-11 min-w-0 flex-1 text-base"
          />
          <select
            name="category"
            defaultValue={categoryFilter}
            className="h-11 rounded-md border border-input bg-transparent px-3 text-base"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.archivedAt ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="from" className="block text-sm text-gray-600">
              From
            </label>
            <Input
              id="from"
              name="from"
              type="date"
              defaultValue={fromDate ?? ""}
              max={today}
              className="h-11 text-base"
            />
          </div>
          <div>
            <label htmlFor="to" className="block text-sm text-gray-600">
              To
            </label>
            <Input
              id="to"
              name="to"
              type="date"
              defaultValue={toDate ?? ""}
              max={today}
              className="h-11 text-base"
            />
          </div>
          <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
            Apply
          </Button>
          {filtersOn && (
            <Link
              href={showVoided ? "/expenses?voided=1" : "/expenses"}
              className="inline-flex h-11 items-center px-3 text-sm text-gray-600 underline"
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-500">
        <p>
          {expenses.length} expense{expenses.length === 1 ? "" : "s"}
          {expenses.length === 100 ? " (latest 100)" : ""}
          {" · "}
          <span className="font-semibold text-gray-900">
            Total of this list: {formatCents(listCents)}
          </span>
        </p>
        <Link href={voidedHref(!showVoided)} className="underline">
          {showVoided ? "Hide voided expenses" : "Show voided expenses"}
        </Link>
      </div>

      {expenses.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {filtersOn
            ? "No expenses found. Try a different search or filter."
            : "No expenses yet. Click Record Expense to add the first one."}
        </div>
      ) : (
        <div className="space-y-3">
          {expenses.map((e) => {
            const isVoided = !!e.voidedAt;
            return (
              <div key={e.id} className="rounded-xl border bg-white p-4">
                <div className={isVoided ? "text-gray-400 line-through" : ""}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-semibold">{e.description}</p>
                      <p className="text-sm">{e.category.name}</p>
                    </div>
                    <p className="text-xl font-bold">{formatCents(toCents(e.amount.toString()))}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span>{formatDate(e.expenseDate)}</span>
                    <span>{METHOD_LABELS[e.method]}</span>
                  </div>
                  {e.notes && <p className="mt-1 text-sm">Notes: {e.notes}</p>}
                </div>
                <p className="mt-1 text-sm text-gray-500">Recorded by {e.createdBy.fullName}</p>
                {isVoided ? (
                  <p className="text-sm font-medium text-red-700">
                    Voided by {e.voidedBy?.fullName ?? "Owner"}
                    {e.voidReason ? `: ${e.voidReason}` : ""}
                  </p>
                ) : (
                  canVoid && <VoidExpense action={voidExpense.bind(null, e.id)} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ExpensesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Expenses</h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/expenses/categories"
            className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
          >
            Categories
          </Link>
          <Link
            href="/expenses/new"
            className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
          >
            Record Expense
          </Link>
        </div>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading expenses...</p>}>
        <ExpenseList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

