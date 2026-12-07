import { redirect } from "next/navigation";
import { ClosureDeclarationChat } from "@/components/closure-declaration-chat";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { getOffice } from "@/lib/offices";
import { listUsers } from "@/lib/users";
import { getClosureSettings, isClosureSetupComplete } from "@/lib/closure-settings";

export default async function NewClosurePage() {
  const session = await requireSession(["asesor"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  const [users, settings] = await withSessionTenant(session, () => Promise.all([listUsers(), getClosureSettings()]));
  const activeAdvisors = users.filter((user) => user.role === "asesor" && user.active);
  const advisors = activeAdvisors.map((user) => ({ username: user.username, name: user.advisorProfile?.fullName ?? user.name }));
  const setupReady = isClosureSetupComplete(settings);
  if (!setupReady) return <section className="panel max-w-3xl p-6"><h2 className="text-lg font-semibold">Configuración de oficina pendiente</h2><p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">La administración debe registrar las categorías y porcentajes de comisión. Después, asignarte una categoría activa para que puedas registrar cierres.</p></section>;
  const currentAdvisor = activeAdvisors.find((user) => user.username === session.username);
  const category = settings.categories.find((item) => item.id === currentAdvisor?.closureCategoryId && item.active);
  if (!currentAdvisor || !category) return <section className="panel max-w-3xl p-6"><h2 className="text-lg font-semibold">Tu asignación está pendiente</h2><p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">Administración aún debe asignarte una categoría activa para calcular tu cierre.</p></section>;
  const commissionAccount = settings.commissionAccount;
  if (!commissionAccount?.bank || !commissionAccount.account || !commissionAccount.holder || !commissionAccount.taxId) return <section className="panel max-w-3xl p-6"><h2 className="text-lg font-semibold">Cuenta bancaria pendiente</h2><p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">Administración debe registrar los datos de la cuenta donde se depositan las comisiones antes de iniciar una declaratoria.</p></section>;
  const team = currentAdvisor.closureTeamId ? settings.groups.find((group) => group.id === currentAdvisor.closureTeamId && group.type === "TEAM" && group.active) : undefined;
  const leader = team?.leaderUsername ? activeAdvisors.find((user) => user.username === team.leaderUsername) : undefined;
  const usesTeamCommission = Boolean(team && team.leaderUsername !== session.username);
  if (currentAdvisor.closureTeamId && (!team || !leader || (usesTeamCommission && category.teamOfficePercent + category.teamLeaderPercent <= 0))) return <section className="panel max-w-3xl p-6"><h2 className="text-lg font-semibold">Configuración de Team pendiente</h2><p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">Administración debe verificar que el Team esté activo, tenga un Team Leader vigente y que los porcentajes de reparto estén configurados para sus integrantes. El Team Leader conserva su cálculo individual.</p></section>;
  return <div><div className="mb-5"><h2 className="text-base font-semibold">Gestión de cierres · {office.name}</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Registra una operación cerrada paso a paso.</p></div><ClosureDeclarationChat advisors={advisors} currentUsername={session.username} commissionAccount={commissionAccount} commissionSetup={{ nationalPercent: settings.nationalOfficePercent!, category, isTeam: usesTeamCommission, teamName: team?.name, teamLeaderName: leader?.advisorProfile?.fullName ?? leader?.name }} /></div>;
}
