import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getOffice } from "@/lib/offices";
import { withSessionTenant } from "@/lib/auth";
import { getClosureSettings } from "@/lib/closure-settings";
import { listUsers } from "@/lib/users";
import { ClosureSettingsForm } from "@/components/closure-settings-form";

export default async function ClosureSettingsPage() {
  const session = await requireSession(["admin", "administrativo"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  const [settings, advisors] = await withSessionTenant(session, () => Promise.all([getClosureSettings(), listUsers()]));
  return <div className="space-y-5"><div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Configuración inicial</p><h2 className="mt-2 text-xl font-semibold">Parámetros de cierres · {office.name}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-ink-mute dark:text-carbon-400">Configura por separado categorías individuales, comisiones para integrantes de Team y agrupaciones. Asigna después una categoría a cada asesor.</p></div><ClosureSettingsForm initial={settings} advisors={advisors.filter((user) => user.role === "asesor").map((user) => ({ username: user.username, name: user.advisorProfile?.fullName ?? user.name, categoryId: user.closureCategoryId, teamId: user.closureTeamId, triple21GroupId: user.closureTriple21GroupId, active: user.active }))} /></div>;
}
