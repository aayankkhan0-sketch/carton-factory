import { Suspense } from "react";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { ExpenseForm } from "../expense-form";
import { createExpense } from "../actions";

async function NewExpenseContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "expenses.create")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to record expenses.
      </p>
    );
  }

  const categories = await prisma.expenseCategory.findMany({
    where: { factoryId: user.factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  if (categories.length === 0) {
    return (
      <div className="rounded-xl border bg-white p-6 text-center">
        <p className="mb-3 text-gray-600">You need at least one expense category first.</p>
        <Link
          href="/expenses/categories"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Manage Categories
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <ExpenseForm
        action={createExpense}
        categories={categories}
        defaultDate={todayInKarachi()}
        submissionKey={randomUUID()}
        backHref="/expenses"
      />
    </div>
  );
}

export default function NewExpensePage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Record Expense</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewExpenseContent />
      </Suspense>
    </div>
  );
}
