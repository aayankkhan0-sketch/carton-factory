
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { FLOW_STATUSES, STATUS_LABELS, BOX_TYPES } from "@/lib/orders";
import { INVENTORY_UNITS, INVENTORY_CATEGORIES } from "@/lib/inventory";
import {
  updateFactoryDetails,
  updateStockRule,
  updateDisplayName,
  changePassword,
} from "./actions";
import { FactoryForm, StockRuleForm, DisplayNameForm, PasswordForm } from "./settings-forms";

const card = "rounded-xl border bg-white p-4 md:p-6";

async function SettingsContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "settings.manage")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to change settings.
      </p>
    );
  }

  const factory = user.factory;
  const stages = [...FLOW_STATUSES, "DELIVERED"] as const;

  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className="mb-4 text-lg font-bold">Factory details</h2>
        <FactoryForm
          action={updateFactoryDetails}
          initial={{
            name: factory.name,
            address: factory.address ?? "",
            phone: factory.phone ?? "",
          }}
        />
      </section>

      <section className={card}>
        <h2 className="mb-4 text-lg font-bold">Inventory rule</h2>
        <StockRuleForm action={updateStockRule} initial={factory.allowNegativeStock} />
      </section>

      <section className={card}>
        <h2 className="mb-4 text-lg font-bold">Your account</h2>
        <div className="mb-5">
          <p className="text-sm text-gray-500">Login email</p>
          <p className="text-base font-medium">{user.email}</p>
        </div>
        <DisplayNameForm action={updateDisplayName} initial={user.fullName} />
      </section>

      <section className={card}>
        <h2 className="mb-4 text-lg font-bold">Change password</h2>
        <PasswordForm action={changePassword} />
      </section>

      <section className={card}>
        <h2 className="mb-3 text-lg font-bold">Fixed settings</h2>
        <dl className="space-y-3 text-base">
          <div>
            <dt className="text-sm text-gray-500">Currency</dt>
            <dd>Pakistani Rupee (Rs.)</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Time zone</dt>
            <dd>Pakistan (Asia/Karachi)</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Production stages</dt>
            <dd>{stages.map((s) => STATUS_LABELS[s]).join(" → ")}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Box types</dt>
            <dd>{BOX_TYPES.join(", ")}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Inventory categories and units</dt>
            <dd>
              {INVENTORY_CATEGORIES.join(", ")}. Units: {INVENTORY_UNITS.join(", ")}.
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-gray-500">
          These are fixed for now. Changing them safely needs care, so ask me if the factory needs a
          different list.
        </p>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Suspense fallback={<p className="text-gray-500">Loading settings...</p>}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
