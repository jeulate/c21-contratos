import { redirect } from "next/navigation";
import { ClosureManagement } from "@/components/closure-management";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { listClosures } from "@/lib/closures";
import { getOffice, listOffices } from "@/lib/offices";
import { runWithTenantContext } from "@/lib/redis";

export default async function ClosuresPage() {
  const session = await requireSession(["admin", "administrativo"]);
  if (session.platformAdmin) {
    const offices = await listOffices();
    const results = await Promise.all(offices.map(async (office) => ({ office, closures: await runWithTenantContext(office.id, () => listClosures()) })));
    const closures = results.flatMap(({ office, closures }) => closures.map((closure) => ({ ...closure, officeId: office.id })));
    return <div className="space-y-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Supervisión SaaS</p><h2 className="mt-2 text-xl font-semibold">Cierres de oficinas</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Vista global de consulta. La aprobación y el rechazo permanecen a cargo del administrador de cada oficina.</p></div><ClosureManagement closures={closures} canManage={false} officeNames={Object.fromEntries(offices.map((office) => [office.id, office.name]))} /></div>;
  }
  if (!session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  return withSessionTenant(session, async () => <ClosureManagement closures={await listClosures()} canManage={session.role === "admin"} />);
}
