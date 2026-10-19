import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createCategory, archiveCategory, restoreCategory } from "../category-actions";
import { CategoryForm } from "./category-form";

async function CategoriesContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "expenses.manageCategories")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to manage categories.
      </p>
    );
  }

  const categories = await prisma.expenseCategory.findMany({
    where: { factoryId: user.factoryId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, archivedAt: true },
  });

  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Add a category</h2>
        <CategoryForm action={createCategory} />
        <p className="mt-3 text-sm text-gray-500">
          Raw Materials is counted automatically from Stock In costs in Inventory, so it is not
          listed here.
        </p>
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Your categories</h2>
        {categories.length === 0 ? (
          <p className="text-gray-500">No categories yet.</p>
        ) : (
          <div className="space-y-3">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
              >
                <p className={c.archivedAt ? "text-gray-400" : "font-medium"}>
                  {c.name}
                  {c.archivedAt && (
                    <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">
                      Archived
                    </span>
                  )}
                </p>
                {c.archivedAt ? (
                  <form action={restoreCategory.bind(null, c.id)}>
                    <button type="submit" className="text-sm text-blue-700 underline">
                      Restore
                    </button>
                  </form>
                ) : (
                  <form action={archiveCategory.bind(null, c.id)}>
                    <button type="submit" className="text-sm text-red-700 underline">
                      Archive
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-sm text-gray-500">
          Archived categories can no longer be chosen for new expenses. Old expenses keep their
          category.
        </p>
      </section>
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/expenses" className="text-sm text-gray-600 underline">
          ← Back to Expenses
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Expense Categories</h1>
      </div>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <CategoriesContent />
      </Suspense>
    </div>
  );
}

