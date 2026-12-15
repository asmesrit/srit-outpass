import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ROLE_HOME_ROUTES } from "@/lib/firebase/auth-helpers";
import { pickPrimaryRole } from "@/lib/roles";

// This is the PWA's start_url — every single app launch from the installed
// icon hits this page. ROLE_HOME_ROUTES[...] evaluating to undefined (role
// missing/unrecognized for any reason) previously meant
// `redirect(undefined)`, which Next.js turns into a literal redirect to
// "/undefined" — reproducing on every launch rather than being a one-off
// glitch. Always fall back to a real path.
export default async function Home() {
  const user = await getCurrentUser();
  redirect((user && ROLE_HOME_ROUTES[pickPrimaryRole(user.roles)]) || "/login");
}
