import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ROLE_HOME_ROUTES } from "@/lib/firebase/auth-helpers";

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? ROLE_HOME_ROUTES[user.role] : "/login");
}
