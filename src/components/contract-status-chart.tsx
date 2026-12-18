import type { ReactNode } from "react";
import { stateLabel } from "@/lib/contract-types";

export function ContractStatusChart({ data, description = "Distribución de los registros del periodo", labels, className = "panel p-5 sm:p-6", icon, compactInAdvisorLayout = false }: { data: [string, number][]; description?: string; labels?: Record<string, string>; className?: string; icon?: ReactNode; compactInAdvisorLayout?: boolean }) {
  const colors: Record<string, string> = { revision: "#BEAF87", firmado: "#1f9d77", observado: "#d76b67", borrador: "#8792a2", anulado: "#DC2626" };
  const total = data.reduce((sum, [, count]) => sum + count, 0);
  let accumulated = 0;
  const stops = data.map(([key, value]) => {
    const start = accumulated;
    accumulated += total ? value / total * 100 : 0;
    return `${colors[key] ?? "#a8a29e"} ${start}% ${accumulated}%`;
  });
  return (
    <section className={className}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink dark:text-white">Contratos por estado</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{description}</p>
        </div>
        {icon}
      </div>
      <div className={`mt-6 flex flex-wrap items-center justify-center gap-6 sm:justify-between ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:mt-3 xl:[@container(min-width:1040px)]:gap-4" : ""}`}>
        <div className={`relative size-36 shrink-0 rounded-full ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:size-24" : ""}`} style={{ background: total ? `conic-gradient(${stops.join(",")})` : "conic-gradient(#e7e5e4 0 100%)" }} role="img" aria-label={`${total} contratos en el gráfico`}>
          <div className={`absolute inset-[15px] grid place-content-center rounded-full bg-white text-center dark:bg-carbon-900 ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:inset-[10px]" : ""}`}><strong className="text-2xl tabular-nums text-ink dark:text-white">{total}</strong><span className="text-[10px] text-ink-mute dark:text-carbon-400">contratos</span></div>
        </div>
        <ul className={`min-w-[150px] flex-1 space-y-3 ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:grid xl:[@container(min-width:1040px)]:grid-cols-2 xl:[@container(min-width:1040px)]:gap-x-5 xl:[@container(min-width:1040px)]:gap-y-2 xl:[@container(min-width:1040px)]:space-y-0" : ""}`}>
          {data.map(([key, value]) => <li key={key} className="flex items-center justify-between gap-3 text-xs"><span className="flex items-center gap-2 text-ink-soft dark:text-carbon-300"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colors[key] ?? "#a8a29e" }} />{labels?.[key] ?? stateLabel(key)}</span><span className="font-semibold tabular-nums text-ink dark:text-carbon-100">{value}</span></li>)}
          {!data.length && <li className="text-sm text-ink-mute dark:text-carbon-400">Sin datos en este periodo.</li>}
        </ul>
      </div>
    </section>
  );
}
