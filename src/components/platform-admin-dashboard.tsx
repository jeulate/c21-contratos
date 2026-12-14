import Link from "next/link";

type OfficeSummary = {
  id: string;
  name: string;
  status: "active" | "inactive";
  closuresEnabled: boolean;
  contracts: number;
  pendingContracts: number;
  closures: number;
  pendingClosures: number;
};

function percent(part: number, total: number) {
  return total ? Math.round((part / total) * 100) : 0;
}

function NumberCard({
  label,
  value,
  detail,
  icon,
  tone = "gold",
}: {
  label: string;
  value: number;
  detail: string;
  icon: "offices" | "contracts" | "review" | "closures";
  tone?: "gold" | "amber" | "blue" | "green";
}) {
  const iconPaths = {
    offices: <><path d="M3.75 20.25h16.5M5.5 20V5.75A1.75 1.75 0 0 1 7.25 4h9.5a1.75 1.75 0 0 1 1.75 1.75V20M9 8h.01M15 8h.01M9 11.5h.01M15 11.5h.01M10 20v-4h4v4" /></>,
    contracts: <><path d="M7 3.75h7l4 4v12.5A1.75 1.75 0 0 1 16.25 22h-9.5A1.75 1.75 0 0 1 5 20.25V5.5a1.75 1.75 0 0 1 2-1.75Z" /><path d="M14 4v4h4M8.5 13h7m-7 3.5h7" /></>,
    review: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    closures: <><path d="M4 6.5h16M4 12h10m-10 5.5h7" /><circle cx="18" cy="17.5" r="3" /><path d="M18 16v1.7l1 0.6" /></>,
  };
  const toneStyles = {
    gold: "bg-gold-100 text-gold-800 dark:bg-gold-500/15 dark:text-gold-200",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200",
    blue: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200",
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
  };

  return (
    <section className="panel relative min-w-0 overflow-hidden p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-mute dark:text-carbon-400">{label}</p>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${toneStyles[tone]}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{iconPaths[icon]}</svg>
        </span>
      </div>
      <p className="mt-5 text-3xl font-semibold tracking-tight tabular-nums text-ink dark:text-white">{value.toLocaleString("es-BO")}</p>
      <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{detail}</p>
      <span aria-hidden="true" className="absolute -bottom-10 -right-4 h-24 w-24 rounded-full bg-gold-100/50 blur-2xl dark:bg-gold-500/10" />
    </section>
  );
}

function PendingBar({ pending, total, label }: { pending: number; total: number; label: string }) {
  const rate = percent(pending, total);
  return (
    <div className="min-w-36">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-semibold tabular-nums text-ink dark:text-carbon-100">{pending.toLocaleString("es-BO")} pendientes</span>
        <span className="tabular-nums text-ink-mute dark:text-carbon-400">{rate}%</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-carbon-800" role="progressbar" aria-label={`${label}: ${rate}% pendientes`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate}>
        <div className={`h-full rounded-full ${rate ? "bg-amber-500 dark:bg-amber-400" : "bg-emerald-500 dark:bg-emerald-400"}`} style={{ width: `${rate}%` }} />
      </div>
    </div>
  );
}

export function PlatformAdminDashboard({ offices }: { offices: OfficeSummary[] }) {
  const activeCount = offices.filter((office) => office.status === "active").length;
  const totalContracts = offices.reduce((sum, office) => sum + office.contracts, 0);
  const pendingContracts = offices.reduce((sum, office) => sum + office.pendingContracts, 0);
  const totalClosures = offices.reduce((sum, office) => sum + office.closures, 0);
  const pendingClosures = offices.reduce((sum, office) => sum + office.pendingClosures, 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700 dark:text-gold-300">Administración global</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white sm:text-3xl">Resumen de la plataforma</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-mute dark:text-carbon-400">Actividad y pendientes consolidados de las oficinas registradas.</p>
        </div>
        <span className="inline-flex w-fit items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-ink-soft dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-300">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Vista exclusiva de administrador de plataforma
        </span>
      </header>

      <section aria-label="Indicadores globales" className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <NumberCard label="Oficinas creadas" value={offices.length} detail={`${activeCount} activas · ${offices.length - activeCount} inactivas`} icon="offices" />
        <NumberCard label="Contratos registrados" value={totalContracts} detail="Total de todas las oficinas" icon="contracts" tone="blue" />
        <NumberCard label="Contratos pendientes" value={pendingContracts} detail={`${percent(pendingContracts, totalContracts)}% del total · en revisión u observados`} icon="review" tone="amber" />
        <NumberCard label="Cierres pendientes" value={pendingClosures} detail={`${percent(pendingClosures, totalClosures)}% del total · en revisión u observados`} icon="closures" tone="green" />
      </section>

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-5 dark:border-carbon-800 sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-ink dark:text-white">Rendimiento por oficina</h2>
            <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Los pendientes incluyen registros en revisión y observados.</p>
          </div>
          <span className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-ink-soft dark:bg-carbon-800 dark:text-carbon-300">{offices.length} {offices.length === 1 ? "oficina" : "oficinas"}</span>
          <Link href="/empresas" className="btn-ghost inline-flex items-center gap-2">Administrar oficinas <span aria-hidden="true">→</span></Link>
        </div>
        {offices.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left">
            <thead className="bg-stone-50 text-[11px] font-semibold uppercase tracking-wide text-ink-mute dark:bg-carbon-950/70 dark:text-carbon-400">
              <tr>
                <th className="px-5 py-3 sm:px-6">Oficina</th>
                <th className="px-5 py-3">Contratos</th>
                <th className="px-5 py-3">Pendientes de contrato</th>
                <th className="px-5 py-3">Cierres</th>
                <th className="px-5 py-3 sm:px-6">Pendientes de cierre</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-carbon-800">
              {offices.map((office) => <tr key={office.id} className="transition hover:bg-gold-50/30 dark:hover:bg-carbon-800/30">
                <td className="px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-100 text-sm font-semibold text-gold-800 dark:bg-gold-500/15 dark:text-gold-200">{office.name.trim().slice(0, 1).toLocaleUpperCase("es-BO")}</span>
                    <div className="min-w-0">
                      <p className="max-w-64 truncate text-sm font-semibold text-ink dark:text-white">{office.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-mute dark:text-carbon-400">
                        <span className={`inline-flex items-center gap-1.5 ${office.status === "active" ? "text-emerald-700 dark:text-emerald-300" : "text-ink-mute dark:text-carbon-400"}`}><i className={`h-1.5 w-1.5 rounded-full ${office.status === "active" ? "bg-emerald-500" : "bg-stone-400"}`} />{office.status === "active" ? "Activa" : "Inactiva"}</span>
                        <span>·</span><span>{office.closuresEnabled ? "Cierres habilitados" : "Cierres deshabilitados"}</span>
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-4"><span className="text-lg font-semibold tabular-nums text-ink dark:text-white">{office.contracts.toLocaleString("es-BO")}</span></td>
                <td className="px-5 py-4"><PendingBar pending={office.pendingContracts} total={office.contracts} label={`Contratos pendientes en ${office.name}`} /></td>
                <td className="px-5 py-4"><span className="text-lg font-semibold tabular-nums text-ink dark:text-white">{office.closures.toLocaleString("es-BO")}</span></td>
                <td className="px-5 py-4 sm:px-6"><PendingBar pending={office.pendingClosures} total={office.closures} label={`Cierres pendientes en ${office.name}`} /></td>
              </tr>)}
            </tbody>
          </table>
        </div> : <div className="px-6 py-14 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-stone-100 text-ink-mute dark:bg-carbon-800 dark:text-carbon-400">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6"><path d="M3.75 20.25h16.5M5.5 20V5.75A1.75 1.75 0 0 1 7.25 4h9.5a1.75 1.75 0 0 1 1.75 1.75V20" /></svg>
          </span>
          <h3 className="mt-4 text-sm font-semibold text-ink dark:text-white">Todavía no hay oficinas registradas</h3>
          <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Cuando crees oficinas, sus contratos y cierres aparecerán aquí.</p>
        </div>}
      </section>
    </div>
  );
}
