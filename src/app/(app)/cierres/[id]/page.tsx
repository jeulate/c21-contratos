import { notFound, redirect } from "next/navigation";
import { ClosureManagement } from "@/components/closure-management";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { getClosure, type Closure } from "@/lib/closures";
import { getOffice, listOffices } from "@/lib/offices";
import { runWithTenantContext } from "@/lib/redis";
import { getUser } from "@/lib/users";

export default async function ClosureDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession(["admin", "administrativo", "asesor"]);
  const { id } = await params;
  let closure: Closure | null = null;
  let officeName: string | undefined;

  if (session.platformAdmin) {
    const offices = (await listOffices()).filter((office) => office.closuresEnabled);
    for (const office of offices) {
      const candidate = await runWithTenantContext(office.id, () => getClosure(id));
      if (candidate) {
        closure = { ...candidate, officeId: office.id };
        officeName = office.name;
        break;
      }
    }
  } else {
    if (!session.officeId) redirect("/dashboard");
    const office = await getOffice(session.officeId);
    if (!office?.closuresEnabled) redirect("/dashboard");
    officeName = office.name;
    closure = await withSessionTenant(session, () => getClosure(id));
  }

  if (!closure || (!session.platformAdmin && closure.officeId !== session.officeId)) notFound();
  if (session.role === "asesor" && closure.registeredBy !== session.username) notFound();

  const advisor = await getUser(closure.registeredBy);
  const advisorPhotoUrl = advisor?.officeId && advisor.advisorProfile?.photoId
    ? `/api/advisors/${encodeURIComponent(advisor.username)}/avatar`
    : undefined;

  return <div className="space-y-4">
    <div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">CENTURY 21 · GESTIÓN</p><h1 className="mt-2 text-xl font-semibold">Detalle del cierre</h1></div>
    <ClosureManagement
      closures={[closure]}
      canManage={session.platformAdmin || session.role === "admin" || session.role === "administrativo"}
      canCorrect={session.role === "asesor"}
      canExport={false}
      currentUsername={session.username}
      officeNames={officeName ? { [closure.officeId]: officeName } : {}}
      detailOnly
      advisorPhotoUrl={advisorPhotoUrl}
    />
  </div>;
}
