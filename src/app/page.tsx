import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import type { UserRole } from "@/lib/types";

const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  student: "/student/new",
  tutor: "/tutor/queue",
  deputy_warden: "/warden/dashboard",
  chief_warden: "/warden/dashboard",
  security: "/security/manual",
  admin: "/admin/users",
};

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? ROLE_HOME_ROUTES[user.role] : "/login");
}
