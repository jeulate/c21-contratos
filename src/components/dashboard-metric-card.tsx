type MetricKind = "documents" | "signed" | "review" | "money" | "chart";
type MetricTrend = { values: number[]; change: number | null };

export const metricCardClassName = "panel flex min-h-[174px] min-w-0 flex-col justify-between rounded-xl p-4 sm:p-5";

export function metricMonths(lastMonth: string) {
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${lastMonth}-01T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + index - 5);
    return date.toISOString().slice(0, 7);
  });
}

export function monthChange(values: number[]) {
  const previous = values.at(-2) ?? 0;
  const current = values.at(-1) ?? 0;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

export function MetricIcon({ kind }: { kind: MetricKind }) {
  const paths = {
    documents: <><path d="M7 3.75h7l4 4v12.5a1.75 1.75 0 0 1-1.75 1.75h-9.5A1.75 1.75 0 0 1 5 20.25V5.5a1.75 1.75 0 0 1 2-1.75Z" /><path d="M14 4v4h4M8.5 13h7m-7 3.5h7" /></>,
    chart: <><path d="M11 3a9 9 0 1 0 10 10H11Z" /><path d="M15 3.5a8 8 0 0 1 5.5 5.5H15Z" /></>,
    signed: <><path d="m5 12 4.5 4.5L19 7" /><circle cx="12" cy="12" r="9" /></>,
    review: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    money: <><path d="M12 3v18m5-14H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{paths[kind]}</svg>;
}

function MetricSparkline({ values, id, label, compact, fillWidth }: { values: number[]; id: string; label?: string; compact?: boolean; fillWidth?: boolean }) {
  const max = Math.max(1, ...values);
  const coords = values.map((value, index) => ({ x: values.length <= 1 ? 80 : index * 160 / (values.length - 1), y: 38 - value / max * 30 }));
  const line = coords.reduce((path, point, index) => {
    if (!index) return `M ${point.x} ${point.y}`;
    const previous = coords[index - 1];
    const middle = (previous.x + point.x) / 2;
    return `${path} C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
  }, "");
  const area = coords.length ? `${line} L ${coords.at(-1)!.x} 46 L ${coords[0].x} 46 Z` : "";
  return <svg viewBox="0 0 160 48" preserveAspectRatio={fillWidth ? "none" : undefined} role="img" aria-label={label ? `Tendencia en ${label} de los últimos seis meses` : "Tendencia mensual de los últimos seis meses"} className={compact ? "h-7 w-full overflow-visible" : "h-11 w-[42%] min-w-20 max-w-36 shrink-0 overflow-visible"}>
    <defs><linearGradient id={`metric-fill-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#BEAF87" stopOpacity=".34" /><stop offset="100%" stopColor="#BEAF87" stopOpacity="0" /></linearGradient></defs>
    <path d={area} fill={`url(#metric-fill-${id})`} />
    <path d={line} fill="none" stroke="#a28d5b" strokeWidth="2" vectorEffect={fillWidth ? "non-scaling-stroke" : undefined} strokeLinecap="round" strokeLinejoin="round" className="dark:stroke-gold-300" />
  </svg>;
}

function MetricComparison({ change, inverseTrend }: { change: number | null; inverseTrend: boolean }) {
  const favorable = change !== null && (inverseTrend ? change < 0 : change > 0);
  const neutral = change === 0 || change === null;
  const trendTone = neutral ? "text-ink-mute dark:text-carbon-400" : favorable ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300";
  return (
    <div className={`mt-1.5 flex items-center gap-1 text-xs font-medium ${trendTone}`}>
      {change === null ? (
        <span className="rounded-full bg-gold-100 px-1.5 py-0.5 text-[10px] font-semibold text-gold-900 dark:bg-gold-500/15 dark:text-gold-200">Nuevo</span>
      ) : (
        <>
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className={`h-3.5 w-3.5 ${change < 0 ? "rotate-180" : ""}`}>
            <path d="M8 13V3m0 0L4.5 6.5M8 3l3.5 3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{Math.abs(change).toLocaleString("es-BO", { maximumFractionDigits: 1 })}%</span>
        </>
      )}
      <span className="font-normal text-ink-mute dark:text-carbon-500">frente al mes pasado</span>
    </div>
  );
}

export function MetricCard({ label, value, sub, kind, detail, trend, inverseTrend = false, secondaryTrend, compactInAdvisorLayout = false }: {
  label: string;
  value: string | number;
  sub?: string;
  kind: MetricKind;
  detail?: string;
  trend: MetricTrend;
  inverseTrend?: boolean;
  secondaryTrend?: number[];
  compactInAdvisorLayout?: boolean;
}) {
  return (
    <section className={`${metricCardClassName} ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:min-h-0 xl:[@container(min-width:1040px)]:p-3" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-soft dark:text-carbon-300">{label}</p>
          {!secondaryTrend && <MetricComparison change={trend.change} inverseTrend={inverseTrend} />}
        </div>
        <span className={`mt-0.5 shrink-0 ${kind === "signed" ? "text-emerald-700 dark:text-emerald-300" : kind === "review" ? "text-amber-700 dark:text-amber-300" : "text-gold-700 dark:text-gold-300"}`}><MetricIcon kind={kind} /></span>
      </div>
      <div className={`mt-3 flex min-w-0 items-end justify-between gap-2 ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:grid xl:[@container(min-width:1040px)]:grid-cols-1 xl:[@container(min-width:1040px)]:[&>svg]:h-7 xl:[@container(min-width:1040px)]:[&>svg]:w-full xl:[@container(min-width:1040px)]:[&>svg]:max-w-none xl:[@container(min-width:1250px)]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" : ""}`}>
        <div className="min-w-0">
          <p className={`break-words text-2xl font-semibold tracking-tight tabular-nums text-ink dark:text-white sm:text-[28px] ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:text-xl" : ""}`}>{value}</p>
          {sub && <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{sub}</p>}
          {detail && <p className="mt-2 break-words text-[11px] leading-snug tabular-nums text-ink-soft dark:text-carbon-300">{detail}</p>}
        </div>
        {secondaryTrend ? (
          <div className={`grid w-[42%] min-w-20 max-w-36 shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-1 text-[10px] text-ink-mute dark:text-carbon-400 ${compactInAdvisorLayout ? "xl:[@container(min-width:1040px)]:w-full xl:[@container(min-width:1040px)]:max-w-none" : ""}`}>
            <span aria-hidden="true">Bs</span>
            <MetricSparkline values={trend.values} id={kind} label="bolivianos" compact fillWidth={compactInAdvisorLayout} />
            <span aria-hidden="true">USD</span>
            <MetricSparkline values={secondaryTrend} id={`${kind}-usd`} label="dólares" compact fillWidth={compactInAdvisorLayout} />
          </div>
        ) : <MetricSparkline values={trend.values} id={kind} fillWidth={compactInAdvisorLayout} />}
      </div>
    </section>
  );
}
