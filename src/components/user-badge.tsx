import { getCurrentUser } from "@/lib/auth";

export async function UserBadge() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <span className="font-medium text-red-600">
        This login is not linked to a factory
      </span>
    );
  }

  return (
    <span className="text-gray-700">
      {user.factory.name} ·{" "}
      <span className="font-semibold">{user.fullName}</span> (
      {user.role === "OWNER" ? "Owner" : "Staff"})
    </span>
  );
}

