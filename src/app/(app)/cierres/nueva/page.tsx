import { redirect } from "next/navigation";
import { ClosureDeclarationChat } from "@/components/closure-declaration-chat";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { getOffice } from "@/lib/offices";
import { listUsers } from "@/lib/users";

export default async function NewClosurePage() {
  const session = await requireSession(["asesor"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  const advisors = await withSessionTenant(session, () => listUsers()).then((users) => users.filter((user) => user.role === "asesor" && user.active && user.advisorProfile).map((user) => ({ username: user.username, name: user.advisorProfile!.fullName })));
  if (!advisors.some((advisor) => advisor.username === session.username)) redirect("/perfil");
  return <div><div className="mb-5"><h2 className="text-base font-semibold">Gestión de cierres · {office.name}</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Registra una operación cerrada paso a paso.</p></div><ClosureDeclarationChat advisors={advisors} currentUsername={session.username} /></div>;
}
