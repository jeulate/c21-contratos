import { redirect } from "next/navigation";
import { ClosureManagement } from "@/components/closure-management";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { listClosures } from "@/lib/closures";
import { getOffice, listOffices } from "@/lib/offices";
import { runWithTenantContext } from "@/lib/redis";

export default async function ClosuresPage() {
  const session = await requireSession(["admin", "administrativo", "asesor"]);
  if (session.platformAdmin) {
    const offices = (await listOffices()).filter((office) => office.closuresEnabled);
    if (!offices.length) redirect("/dashboard");
    const results = await Promise.all(offices.map(async (office) => ({ office, closures: await runWithTenantContext(office.id, () => listClosures()) })));
    const closures = results.flatMap(({ office, closures }) => closures.map((closure) => ({ ...closure, officeId: office.id }))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return <div className="space-y-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Supervisión SaaS</p><h2 className="mt-2 text-xl font-semibold">Cierres de oficinas</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Vista global de revisión para las oficinas con gestión de cierres habilitada.</p></div><ClosureManagement closures={closures} canManage officeNames={Object.fromEntries(offices.map((office) => [office.id, office.name]))} /></div>;
  }
  if (!session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  return withSessionTenant(session, async () => {
    const closures = await listClosures();
    if (session.role === "asesor") {
      const ownClosures = closures.filter((closure) => closure.registeredBy === session.username);
      return <div className="space-y-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Mis declaratorias</p><h2 className="mt-2 text-xl font-semibold">Estado de mis cierres</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Consulta la revisión y corrige los cierres observados por Administración.</p></div><ClosureManagement closures={ownClosures} canManage={false} canCorrect canExport={false} currentUsername={session.username} /></div>;
    }
    return <ClosureManagement closures={closures} canManage />;
  });
}
