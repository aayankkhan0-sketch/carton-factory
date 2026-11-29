import { getCurrentUser } from "@/lib/auth";
import { Sidebar } from "@/components/sidebar";

export async function SidebarWithName() {
  const user = await getCurrentUser();
  return <Sidebar factoryName={user?.factory.name ?? "Carton Factory"} />;
}
