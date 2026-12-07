import { redirect } from "next/navigation";
import { ClosureManagement } from "@/components/closure-management";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { listClosures } from "@/lib/closures";
import { getOffice } from "@/lib/offices";

export default async function ClosuresPage() {
  const session = await requireSession(["admin", "administrativo"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  return withSessionTenant(session, async () => <ClosureManagement closures={await listClosures()} canManage={session.role === "admin"} />);
}
