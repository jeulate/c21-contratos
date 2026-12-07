import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getOffice } from "@/lib/offices";

export default async function ClosureSettingsPage() {
  const session = await requireSession(["admin"]);
  if (session.platformAdmin || !session.officeId) redirect("/dashboard");
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) redirect("/dashboard");
  return <section className="panel p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Etapa de configuración</p><h2 className="mt-2 text-xl font-semibold">Parámetros de cierres de {office.name}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-ink-mute dark:text-carbon-400">Aquí se configurarán categorías de asesores, porcentajes de comisión, reparto entre oficina nacional y oficina local, y reglas de equipos. Estos parámetros se definirán antes de habilitar cálculos y verificaciones financieras.</p><div className="mt-6 grid gap-3 sm:grid-cols-3">{["Categorías y comisiones", "Reparto de oficina", "Equipos y porcentajes"].map((title) => <div key={title} className="rounded-xl border border-stone-200 p-4 text-sm font-medium dark:border-carbon-700">{title}<p className="mt-1 text-xs font-normal text-ink-mute dark:text-carbon-400">Pendiente de configuración</p></div>)}</div></section>;
}
