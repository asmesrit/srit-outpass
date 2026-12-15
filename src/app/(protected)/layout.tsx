import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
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

  return (
    <div className="flex min-h-full flex-col bg-surface">
      <AppHeader user={user} />
      <InstallBanner />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
