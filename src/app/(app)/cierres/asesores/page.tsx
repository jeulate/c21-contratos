import { redirect } from "next/navigation";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { getOffice } from "@/lib/offices";
import { listUsers } from "@/lib/users";

export default async function ClosureAdvisorsPage() {
  const session = await requireSession(["admin"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  const advisors = await withSessionTenant(session, () => listUsers()).then((users) => users.filter((user) => user.role === "asesor" && user.advisorProfile));
  return <section className="panel overflow-hidden"><div className="border-b border-stone-200 p-5 dark:border-carbon-800"><h2 className="font-semibold">Asesores de la oficina</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Perfiles disponibles para registrar captadores y colocadores en una declaratoria.</p></div><div className="divide-y divide-stone-100 dark:divide-carbon-800">{advisors.map((user) => <article key={user.username} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{user.advisorProfile?.fullName}</p><p className="text-xs text-ink-mute dark:text-carbon-400">@{user.username} · {user.advisorProfile?.email}</p></div><span className={`rounded-full px-2.5 py-1 text-xs ${user.active ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-stone-100 text-ink-mute dark:bg-carbon-800"}`}>{user.active ? "Activo" : "Inactivo"}</span></article>)}{!advisors.length && <p className="p-8 text-center text-sm text-ink-mute">No hay asesores con perfil registrado en esta oficina.</p>}</div></section>;
}
