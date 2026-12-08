import { redirect } from "next/navigation";
import Link from "next/link";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { getOffice } from "@/lib/offices";
import { listUsers } from "@/lib/users";
import { getClosureSettings } from "@/lib/closure-settings";
import { ClosureAdvisorAssignments } from "@/components/closure-advisor-assignments";

export default async function ClosureAdvisorsPage() {
  const session = await requireSession(["admin", "administrativo"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  const [users, settings] = await withSessionTenant(session, () => Promise.all([listUsers(), getClosureSettings()]));
  const advisors = users.filter((user) => user.role === "asesor").map((user) => ({ username: user.username, name: user.advisorProfile?.fullName ?? user.name, active: user.active, categoryId: user.closureCategoryId, teamId: user.closureTeamId, triple21GroupId: user.closureTriple21GroupId }));
  return <div className="space-y-5"><div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Configuración de oficina</p><h2 className="mt-2 text-xl font-semibold">Asesores de {office.name}</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Las asignaciones de categoría, Team y Triple 21 se mantienen dentro de esta oficina.</p></div>{!settings.categories.some((category) => category.active) && <p role="status" className="rounded-xl border border-gold-200 bg-gold-50 p-4 text-sm text-gold-900 dark:border-gold-500/20 dark:bg-gold-500/10 dark:text-gold-100">Primero registra al menos una categoría en <Link className="font-semibold underline" href="/cierres/configuracion">Configuración de cierres</Link>.</p>}<ClosureAdvisorAssignments advisors={advisors} categories={settings.categories} groups={settings.groups} /></div>;
}
