import { redirect } from "next/navigation";
import { NotificationsInbox } from "@/components/notifications-inbox";
import { requireSession } from "@/lib/auth";
import { listHeaderNotifications } from "@/lib/header-notifications";
import { getOffice } from "@/lib/offices";

export default async function NotificationsPage() {
  const session = await requireSession();
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const [notifications, office] = await Promise.all([
    listHeaderNotifications(session),
    getOffice(session.officeId),
  ]);
  return <NotificationsInbox key={`${session.username}:${session.officeId}`} notifications={notifications} officeId={session.officeId} officeName={office?.name} />;
}
