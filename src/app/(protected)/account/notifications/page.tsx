import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getRecentNotifications } from "@/lib/notifications";
import { AutoRefresh } from "@/components/AutoRefresh";
import { EmptyState } from "@/components/EmptyState";
import { formatDateTime } from "@/lib/formatDate";
import { NotificationList } from "./NotificationList";

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const notifications = await getRecentNotifications(user.uid);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <AutoRefresh view="notifications" />
      <h1 className="text-2xl font-semibold text-text-primary">Notifications</h1>
      <div className="mt-6">
        {notifications.length === 0 ? (
          <EmptyState title="No notifications yet" />
        ) : (
          <NotificationList
            items={notifications.map((n) => ({ ...n, when: formatDateTime(n.createdAt) }))}
          />
        )}
      </div>
    </div>
  );
}
