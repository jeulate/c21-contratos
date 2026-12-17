import type { ReactNode } from "react";
import Link from "next/link";
import { contractExpirationDate, UPCOMING_EXPIRY_WINDOW_DAYS } from "@/lib/contract-validity";
import { typeLabel } from "@/lib/contract-types";
import type { AdvisorReviewNotification, Contract } from "@/lib/contracts";
import { formatBoliviaDateTime } from "@/lib/format-date-time";
import { AdvisorReviewNotifications } from "@/components/advisor-review-notifications";
import { AdvisorClosureReviewNotifications } from "@/components/advisor-closure-review-notifications";
import { ContractStatusChart } from "@/components/contract-status-chart";
import { totalApprovedAdvisorCommissions } from "@/lib/closure-commission";
import type { Closure } from "@/lib/closures";

const timeZone = "America/La_Paz";

function boliviaDate(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDate(date: string, amount: number) {
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-BO", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
}

function getApprovedAt(contract: Contract) {
  return contract.history.findLast((entry) => entry.changes.includes("Cambió estado de revision a firmado"))?.at ?? contract.updatedAt;
}

const iconPaths = {
    contracts: <><path d="M7 3.75h7l4 4v12.5A1.75 1.75 0 0 1 16.25 22h-9.5A1.75 1.75 0 0 1 5 20.25V5.5a1.75 1.75 0 0 1 2-1.75Z" /><path d="M14 4v4h4M8.5 13h7m-7 3.5h7" /></>,
    review: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    wallet: <><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 8V6a2 2 0 0 1 2-2h12m4 8h-5a2 2 0 0 0 0 4h5" /></>,
    chart: <><path d="M11 3a9 9 0 1 0 10 10H11Z" /><path d="M15 3.5a8 8 0 0 1 5.5 5.5H15Z" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4M16.5 3v4M4 9.5h16" /></>,
  };

function SummaryCard({ title, value, hint, icon }: { title: string; value: number; hint: string; icon: "contracts" | "review" | "calendar" }) {
  return (
    <section className="panel relative min-w-0 overflow-hidden p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-mute dark:text-carbon-400">{title}</p>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{iconPaths[icon]}</svg>
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-ink dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{hint}</p>
      <span aria-hidden="true" className="absolute -bottom-8 -right-5 h-24 w-24 rounded-full bg-gold-100/50 blur-2xl dark:bg-gold-500/10" />
    </section>
  );
}

const amountFormatter = new Intl.NumberFormat("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const indicatorCard = "min-w-0 rounded-xl bg-white p-4 dark:bg-carbon-900 sm:p-5";

function IndicatorIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-5">{iconPaths[name]}</svg>
    </span>
  );
}

function IndicatorCard({ title, icon, children }: { title: string; icon: keyof typeof iconPaths; children: ReactNode }) {
  return (
    <section className={indicatorCard}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink dark:text-white">{title}</h2>
        <IndicatorIcon name={icon} />
      </div>
      {children}
    </section>
  );
}

function MonthComparison({ current, previous, format = String }: { current: number; previous: number; format?: (value: number) => string }) {
  const scale = Math.max(Math.abs(current), Math.abs(previous), 1);
  return (
    <dl className="space-y-1.5 text-xs text-ink-mute dark:text-carbon-300">
      {[{ label: "Mes actual", value: current, color: "bg-gold-600 dark:bg-gold-300" }, { label: "Mes anterior", value: previous, color: "bg-stone-400 dark:bg-carbon-400" }].map(({ label, value, color }) => (
        <div key={label}>
          <div className="flex flex-wrap justify-between gap-x-2">
            <dt>{label}</dt>
            <dd className="font-medium tabular-nums text-ink dark:text-white">{format(value)}</dd>
          </div>
          <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-carbon-800">
            <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.abs(value) / scale * 100}%` }} />
          </div>
        </div>
      ))}
    </dl>
  );
}

function AdvisorIndicators({ contracts, closures, today }: { contracts: Contract[]; closures: Closure[]; today: string }) {
  const currentMonth = today.slice(0, 7);
  const previousMonth = shiftDate(`${currentMonth}-01`, -1).slice(0, 7);
  const monthOf = (timestamp: string) => boliviaDate(new Date(timestamp)).slice(0, 7);
  const commissionTotals = totalApprovedAdvisorCommissions(closures);
  const closureApprovals = closures.flatMap((closure) => {
    const approval = closure.history.findLast((entry) => entry.status === "verificado");
    return approval ? [{ closure, month: monthOf(approval.changedAt) }] : [];
  });
  const commissionsFor = (month: string) => totalApprovedAdvisorCommissions(closureApprovals.filter((item) => item.month === month).map((item) => item.closure));
  const currentCommissions = commissionsFor(currentMonth);
  const previousCommissions = commissionsFor(previousMonth);

  const createdMonths = contracts.map((contract) => monthOf(contract.createdAt));
  const pending = contracts.filter((contract) => contract.estado === "revision");
  const pendingMonths = pending.flatMap((contract) => {
    const submitted = contract.history.findLast((entry) => entry.changes.some((change) => /^Cambió estado de \S+ a revision$/.test(change) || change === "Contrato creado y enviado a revisión legal"));
    return submitted ? [monthOf(submitted.at)] : [];
  });
  const countMonth = (months: string[], month: string) => months.filter((value) => value === month).length;

  return (
    <section aria-label="Indicadores del asesor" className="grid min-w-0 gap-2 rounded-2xl border border-stone-200 bg-stone-100 p-2 dark:border-carbon-800 dark:bg-carbon-800/60 sm:grid-cols-2">
      <IndicatorCard title="Monto total de cierres aprobados" icon="wallet">
        <p className="mb-3 text-xs text-ink-mute dark:text-carbon-400">Tu comisión acumulada por moneda</p>
        <div className="grid gap-3 md:grid-cols-2">
          {(["BOB", "USD"] as const).map((currency) => {
            const prefix = currency === "BOB" ? "Bs" : "USD";
            const format = (amount: number) => `${prefix} ${amountFormatter.format(amount)}`;
            return (
              <div key={currency} className="min-w-0">
                <p className="mb-2 break-words text-lg font-semibold tabular-nums text-ink dark:text-white">{format(commissionTotals[currency])}</p>
                <MonthComparison current={currentCommissions[currency]} previous={previousCommissions[currency]} format={format} />
              </div>
            );
          })}
        </div>
      </IndicatorCard>
      <IndicatorCard title="Contratos creados" icon="contracts">
        <p className="mb-2 text-3xl font-semibold tabular-nums text-ink dark:text-white">{contracts.length}</p>
        <MonthComparison current={countMonth(createdMonths, currentMonth)} previous={countMonth(createdMonths, previousMonth)} />
      </IndicatorCard>
      <IndicatorCard title="Pendientes de revisión" icon="review">
        <p className="mb-1 text-3xl font-semibold tabular-nums text-ink dark:text-white">{pending.length}</p>
        <p className="mb-2 text-xs text-ink-mute dark:text-carbon-400">Según el mes del último envío a revisión</p>
        <MonthComparison current={countMonth(pendingMonths, currentMonth)} previous={countMonth(pendingMonths, previousMonth)} />
      </IndicatorCard>
      <ContractStatusChart
        data={[
          ["firmado", contracts.filter((contract) => contract.estado === "firmado").length],
          ["revision", pending.length],
          ["anulado", contracts.filter((contract) => contract.estado === "anulado").length],
          ["observado", contracts.filter((contract) => contract.estado === "observado").length],
        ]}
        description="Estado actual de tus contratos en esta oficina"
        labels={{ firmado: "Aprobados", anulado: "Anulados", observado: "Observados" }}
        className={indicatorCard}
        icon={<IndicatorIcon name="chart" />}
      />
    </section>
  );
}

export function AdvisorDashboard({ advisorName, contracts, reviewNotifications, readReviewNotificationIds, closureReviewNotifications, advisorClosures }: { advisorName: string; contracts: Contract[]; reviewNotifications: AdvisorReviewNotification[]; readReviewNotificationIds: string[]; closureReviewNotifications: Closure[]; advisorClosures: Closure[] | null }) {
  const showClosureReviews = advisorClosures !== null;
  const today = boliviaDate(new Date());
  const expiryThrough = shiftDate(today, UPCOMING_EXPIRY_WINDOW_DAYS);
  const upcoming = contracts
    .filter((contract) => contract.estado !== "anulado")
    .map((contract) => ({
      contract,
      expiration: contractExpirationDate(contract.fecha, contract.vigenciaCantidad, contract.vigenciaUnidad),
    }))
    .filter((item): item is { contract: Contract; expiration: string } => Boolean(item.expiration && item.expiration >= today && item.expiration <= expiryThrough))
    .sort((a, b) => a.expiration.localeCompare(b.expiration) || a.contract.cliente.localeCompare(b.contract.cliente));
  const visibleUpcoming = upcoming.slice(0, 4);
  const approved = contracts
    .filter((contract) => contract.estado === "firmado")
    .map((contract) => ({ contract, approvedAt: getApprovedAt(contract) }))
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt));
  const visibleApproved = approved.slice(0, 3);
  const pendingReview = contracts.filter((contract) => contract.estado === "revision").length;

  const summaryCards = (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <SummaryCard title="Contratos creados" value={contracts.length} hint="Total de contratos de tu oficina creados por ti" icon="contracts" />
      <SummaryCard title="Pendientes de revisión" value={pendingReview} hint="Contratos que esperan revisión legal" icon="review" />
      <SummaryCard title="Por vencer" value={upcoming.length} hint={`Próximos ${UPCOMING_EXPIRY_WINDOW_DAYS} días`} icon="calendar" />
    </div>
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-700 dark:text-gold-300">Century 21 · gestión</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white sm:text-3xl">Hola, {advisorName}</h1>
          <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">Este es el resumen de tus contratos y próximos vencimientos.</p>
        </div>
        <Link href="/contratos/nuevo" className="btn inline-flex w-full items-center justify-center gap-2 sm:w-auto">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
          Crear contrato
        </Link>
      </header>

      {!showClosureReviews && summaryCards}

      <div className={`grid min-w-0 items-start gap-4 ${showClosureReviews ? "lg:grid-cols-2" : ""}`}>
        <AdvisorReviewNotifications notifications={reviewNotifications} readNotificationIds={readReviewNotificationIds} />
        {showClosureReviews && <AdvisorClosureReviewNotifications closures={closureReviewNotifications} />}
      </div>

      {advisorClosures && <AdvisorIndicators contracts={contracts} closures={advisorClosures} today={today} />}

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
        <section className="panel min-w-0 overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-base font-semibold text-ink dark:text-white">Próximos vencimientos</h2>
              <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Contratos que vencen en los próximos {UPCOMING_EXPIRY_WINDOW_DAYS} días</p>
            </div>
            <Link href="/contratos" className="text-sm font-semibold text-gold-700 transition hover:text-gold-600 dark:text-gold-300">Ir a mis contratos →</Link>
          </div>

          {visibleUpcoming.length > 0 ? <ul className="divide-y divide-stone-100 dark:divide-carbon-800">
            {visibleUpcoming.map(({ contract, expiration }) => <li key={contract.id}>
              <Link href={`/contratos/${contract.id}`} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-gold-50/50 dark:hover:bg-carbon-800/50 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
                <time dateTime={expiration} className="shrink-0 text-sm font-semibold tabular-nums text-ink-mute dark:text-carbon-300 sm:w-28">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-gold-700 dark:text-gold-300">Vence</span>
                  <span className="mt-1 block text-ink dark:text-white">{formatDate(expiration)}</span>
                </time>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink dark:text-white">{typeLabel(contract.tipo)}</span>
                  <span className="mt-1 block truncate text-xs text-ink-mute dark:text-carbon-400">Cliente: {contract.cliente}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-gold-700 dark:text-gold-300">Ver contrato<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              </Link>
            </li>)}
          </ul> : <div className="px-5 py-10 text-center sm:px-6">
            <p className="text-sm font-medium text-ink dark:text-white">No tienes contratos próximos a vencer.</p>
            <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Los contratos con vigencia registrada aparecerán aquí hasta 30 días antes de su vencimiento.</p>
          </div>}
          {upcoming.length > visibleUpcoming.length && <div className="border-t border-stone-100 bg-stone-50/60 px-5 py-3 dark:border-carbon-800 dark:bg-carbon-950/40 sm:px-6"><Link href="/contratos" className="text-sm font-semibold text-gold-700 underline decoration-gold-300 underline-offset-4 dark:text-gold-300">Ver los {upcoming.length - visibleUpcoming.length} vencimientos restantes →</Link></div>}
        </section>

        <section className="panel min-w-0 overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-base font-semibold text-ink dark:text-white">Contratos aprobados</h2>
              <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Tres aprobaciones más recientes, listas para consultar</p>
            </div>
            <Link href="/contratos?estado=firmado" className="text-sm font-semibold text-gold-700 transition hover:text-gold-600 dark:text-gold-300">Ver aprobados →</Link>
          </div>

          {visibleApproved.length > 0 ? <ul className="divide-y divide-stone-100 dark:divide-carbon-800">
            {visibleApproved.map(({ contract, approvedAt }) => <li key={contract.id}>
              <Link href={`/contratos/${contract.id}`} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-gold-50/50 dark:hover:bg-carbon-800/50 sm:flex-row sm:items-center sm:gap-4 sm:px-6">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-5 w-5"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink dark:text-white">{typeLabel(contract.tipo)}</span>
                  <span className="mt-1 block truncate text-xs text-ink-mute dark:text-carbon-400">Cliente: {contract.cliente}</span>
                </span>
                <span className="shrink-0 text-xs text-ink-mute dark:text-carbon-400">Aprobado<time dateTime={approvedAt} className="mt-1 block tabular-nums">{formatBoliviaDateTime(approvedAt)}</time></span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-gold-700 dark:text-gold-300">Ver contrato<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              </Link>
            </li>)}
          </ul> : <div className="px-5 py-10 text-center sm:px-6">
            <p className="text-sm font-medium text-ink dark:text-white">Aún no tienes contratos aprobados.</p>
            <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Los contratos aprobados por Legal o Administración aparecerán aquí.</p>
          </div>}
          {approved.length > visibleApproved.length && <div className="border-t border-stone-100 bg-stone-50/60 px-5 py-3 dark:border-carbon-800 dark:bg-carbon-950/40 sm:px-6"><Link href="/contratos?estado=firmado" className="text-sm font-semibold text-gold-700 underline decoration-gold-300 underline-offset-4 dark:text-gold-300">Ver los {approved.length - visibleApproved.length} contratos aprobados restantes →</Link></div>}
        </section>
      </div>
    </div>
  );
}
