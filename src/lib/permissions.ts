// The software has one kind of login: the Owner.
export type RoleName = "OWNER";

export type Permission =
  | "customers.view"
  | "customers.create"
  | "customers.edit"
  | "customers.archive"
  | "quotations.view"
  | "quotations.create"
  | "quotations.edit"
  | "quotations.confirm"
  | "quotations.discard"
  | "orders.view"
  | "orders.create"
  | "orders.edit"
  | "orders.cancel"
  | "orders.changeStatus"
  | "orders.setAnyStage"
  | "orders.viewRates"
  | "orders.viewCosting"
  | "orders.editCosting"
  | "orders.deliver"
  | "orders.voidDelivery"
  | "inventory.view"
  | "inventory.manageItems"
  | "inventory.stockIn"
  | "inventory.stockOut"
  | "inventory.adjust"
  | "inventory.void"
  | "inventory.viewCosts"
  | "payments.view"
  | "payments.create"
  | "payments.void"
  | "expenses.view"
  | "expenses.create"
  | "expenses.void"
  | "expenses.manageCategories"
  | "settings.manage"
  | "finance.view";

const rolePermissions: Record<RoleName, Permission[]> = {
  OWNER: [
    "customers.view",
    "customers.create",
    "customers.edit",
    "customers.archive",
    "quotations.view",
    "quotations.create",
    "quotations.edit",
    "quotations.confirm",
    "quotations.discard",
    "orders.view",
    "orders.create",
    "orders.edit",
    "orders.cancel",
    "orders.changeStatus",
    "orders.setAnyStage",
    "orders.viewRates",
    "orders.viewCosting",
    "orders.editCosting",
    "orders.deliver",
    "orders.voidDelivery",
    "inventory.view",
    "inventory.manageItems",
    "inventory.stockIn",
    "inventory.stockOut",
    "inventory.adjust",
    "inventory.void",
    "inventory.viewCosts",
    "payments.view",
    "payments.create",
    "payments.void",
    "expenses.view",
    "expenses.create",
    "expenses.void",
    "expenses.manageCategories",
    "settings.manage",
    "finance.view",
  ],
};

export function can(role: RoleName, permission: Permission): boolean {
  return rolePermissions[role].includes(permission);
}

