import { redirect } from "next/navigation";
import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getUnreadCount } from "@/lib/notifications";
import { syncPassLifecycle } from "@/lib/outpass/lifecycle";
import { BackButton } from "@/components/BackButton";
import { ROLE_HOME_ROUTES, pickPrimaryRole } from "@/lib/roles";
import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { InstallBanner } from "@/components/InstallBanner";

// Shared shell for every signed-in route (student/tutor/warden/security/admin/
// account). Provides the persistent header (nav + user menu + logout) in one
// place instead of each page building its own. This is a lightweight
// "is anyone logged in" gate for rendering the header — the specific
// per-section role restriction (e.g. only students may see /student/*) still
// lives in each page's own `requireRole([...])` call, which is the real
// enforcement.
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Runs after the page has been sent, so it never slows anyone down.
  after(syncPassLifecycle);

  const unreadCount = await getUnreadCount(user.uid);

  return (
    <div className="flex min-h-full flex-col bg-surface">
      <AppHeader user={user} unreadCount={unreadCount} />
      <InstallBanner />
      <main className="flex-1">
        <BackButton homeHref={ROLE_HOME_ROUTES[pickPrimaryRole(user.roles)]} />
        {children}
      </main>
      <Footer />
    </div>
  );
}
