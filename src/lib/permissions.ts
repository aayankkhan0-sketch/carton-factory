export type RoleName = "OWNER" | "STAFF";

export type Permission =
  | "customers.view"
  | "customers.create"
  | "customers.edit"
  | "customers.archive"
  | "finance.view";

const rolePermissions: Record<RoleName, Permission[]> = {
  OWNER: [
    "customers.view",
    "customers.create",
    "customers.edit",
    "customers.archive",
    "finance.view",
  ],
  STAFF: ["customers.view", "customers.create"],
};

export function can(role: RoleName, permission: Permission): boolean {
  return rolePermissions[role].includes(permission);
}
