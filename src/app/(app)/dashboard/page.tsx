import Image from "next/image";
import Link from "next/link";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { listAdvisorReviewNotifications, listContracts, listReadAdvisorReviewNotifications, type Contract } from "@/lib/contracts";
import { typeLabel } from "@/lib/contract-types";
import { StateBadge } from "@/components/badge";
import { DashboardDateRangePicker } from "@/components/dashboard-date-range-picker";
import { ContractStatusChart } from "@/components/contract-status-chart";
import { AdvisorDashboard } from "@/components/advisor-dashboard";
import { MetricCard, metricMonths, monthChange } from "@/components/dashboard-metric-card";
import { getDashboardExchangeRate } from "@/lib/dashboard-settings";
import { getCurrencyCatalog } from "@/lib/contract-currencies";
import { getUser, listUsers } from "@/lib/users";
import { getOffice, listOffices } from "@/lib/offices";
import { listClosures, listUnreadClosureReviewNotifications, type Closure } from "@/lib/closures";
import { runWithTenantContext } from "@/lib/redis";
import { PlatformAdminDashboard } from "@/components/platform-admin-dashboard";
import { getCachedOfficeStorageUsage } from "@/lib/contract-evidence";

const timeZone = "America/La_Paz";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const chartGold = "#BEAF87";
const chartSlate = "#7c8798";

function isDateInput(value?: string): value is string {
  if (!value || !datePattern.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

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

function monthKey(value?: string) {
  return value ? boliviaDate(new Date(value)).slice(0, 7) : undefined;
}

function dayDistance(from: string, to: string) {
  return Math.floor((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

function getSignedAt(contract: Contract) {
  const event = contract.history?.findLast((item) => item.changes.some((change) => /\ba firmado\s*$/i.test(change)));
  if (event?.at) return event.at;
  return contract.estado === "firmado" ? contract.updatedAt : undefined;
}

function countBy<T>(items: T[], getKey: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = getKey(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function TrendChart({ data }: { data: { label: string; created: number; signed: number }[] }) {
  const max = Math.max(1, ...data.flatMap((item) => [item.created, item.signed]));
  const x = (index: number) => data.length <= 1 ? 380 : 44 + (index * 672) / (data.length - 1);
  const y = (value: number) => 202 - (value / max) * 158;
  const line = (field: "created" | "signed") => data.map((point, index) => `${index ? "L" : "M"} ${x(index)} ${y(point[field])}`).join(" ");
  const area = (field: "created" | "signed") => `${line(field)} L ${x(data.length - 1)} 210 L ${x(0)} 210 Z`;
  const guideValues = [0, Math.ceil(max / 2), max];

  return (
    <section className="panel min-h-[330px] min-w-0 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-sm font-semibold text-ink dark:text-white">Actividad de contratos</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Registros y firmas a lo largo del periodo</p></div>
        <div className="flex gap-4 text-xs text-ink-mute dark:text-carbon-400"><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-gold-500" />Registrados</span><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-slate-500" />Firmados</span></div>
      </div>
      <div className="mt-5 overflow-hidden">
        <svg viewBox="0 0 760 250" role="img" aria-label="Gráfico de contratos registrados y firmados en el periodo" className="h-60 w-full overflow-visible">
          {guideValues.map((value, index) => {
            const gy = 202 - (value / max) * 158;
            return <g key={`${value}-${index}`}><line x1="38" x2="728" y1={gy} y2={gy} stroke="currentColor" className="text-stone-200 dark:text-carbon-800" strokeDasharray="3 5" /><text x="4" y={gy + 4} className="fill-ink-mute text-[11px] dark:fill-carbon-500">{value}</text></g>;
          })}
          <path d={area("created")} fill={chartGold} fillOpacity=".12" />
          <path d={area("signed")} fill={chartSlate} fillOpacity=".08" />
          <path d={line("created")} fill="none" stroke={chartGold} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d={line("signed")} fill="none" stroke={chartSlate} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {data.map((point, index) => <g key={point.label}><circle cx={x(index)} cy={y(point.created)} r="3.5" fill={chartGold} stroke="white" strokeWidth="1.5" /><circle cx={x(index)} cy={y(point.signed)} r="3" fill={chartSlate} stroke="white" strokeWidth="1.5" /><text x={x(index)} y="235" textAnchor="middle" className="fill-ink-mute text-[10px] dark:fill-carbon-500">{point.label}</text></g>)}
        </svg>
      </div>
    </section>
  );
}

function PendingContractsPanel({ contracts, title, description }: { contracts: Contract[]; title: string; description: string }) {
  return <section aria-label={title} className="panel min-w-0 overflow-hidden">
    <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:px-6"><div className="min-w-0"><h2 className="text-sm font-semibold text-ink dark:text-white">{title}</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{description}</p></div><span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-bold tabular-nums text-amber-950 dark:border-gold-300/50 dark:bg-gold-500/25 dark:text-gold-50">{contracts.length}</span></div>
    {contracts.length ? <ul className="max-h-[224px] divide-y divide-stone-100 overflow-y-auto dark:divide-carbon-800">{contracts.slice(0, 5).map((contract) => <li key={contract.id} className="flex min-w-0 items-center justify-between gap-3 px-5 py-3 sm:px-6"><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink dark:text-white">{contract.cliente}</p><p className="mt-1 truncate text-xs text-ink-mute dark:text-carbon-400">#{contract.id} · {contract.asesorNombre}</p></div><Link href={`/contratos/${contract.id}`} className="btn-ghost shrink-0 px-3 py-1.5 text-xs">Revisar</Link></li>)}</ul> : <p className="px-5 py-8 text-center text-sm text-ink-mute dark:text-carbon-400">No hay contratos pendientes de aprobación.</p>}
    {contracts.length > 5 && <div className="border-t border-stone-100 px-5 py-3 dark:border-carbon-800 sm:px-6"><Link href="/contratos" className="text-xs font-semibold text-gold-700 underline decoration-gold-300 underline-offset-2 dark:text-gold-300">Ver todos los contratos →</Link></div>}
  </section>;
}

function PendingClosuresPanel({ closures }: { closures: Closure[] }) {
  return <section aria-label="Cierres pendientes de aprobación" className="panel min-w-0 overflow-hidden">
    <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:px-6"><div className="min-w-0"><h2 className="text-sm font-semibold text-ink dark:text-white">Cierres por revisar</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Declaratorias que esperan validación administrativa.</p></div><span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-bold tabular-nums text-amber-950 dark:border-gold-300/50 dark:bg-gold-500/25 dark:text-gold-50">{closures.length}</span></div>
    {closures.length ? <ul className="max-h-[224px] divide-y divide-stone-100 overflow-y-auto dark:divide-carbon-800">{closures.slice(0, 5).map((closure) => <li key={closure.id} className="flex min-w-0 items-center justify-between gap-3 px-5 py-3 sm:px-6"><div className="min-w-0"><p className="truncate text-sm font-semibold text-ink dark:text-white">{closure.transactionType} · {closure.propertyId}</p><p className="mt-1 truncate text-xs text-ink-mute dark:text-carbon-400">{closure.registeredByName} · {closure.propertyAddress}</p></div><Link href={`/cierres/${closure.id}`} className="btn-ghost shrink-0 px-3 py-1.5 text-xs">Revisar</Link></li>)}</ul> : <p className="px-5 py-8 text-center text-sm text-ink-mute dark:text-carbon-400">No hay cierres pendientes de aprobación.</p>}
    {closures.length > 5 && <div className="border-t border-stone-100 px-5 py-3 dark:border-carbon-800 sm:px-6"><Link href="/cierres" className="text-xs font-semibold text-gold-700 underline decoration-gold-300 underline-offset-2 dark:text-gold-300">Ver todos los cierres →</Link></div>}
  </section>;
}

function BarRanking({ title, data }: { title: string; data: [string, number][] }) {
  const rows = data.slice(0, 5);
  const max = Math.max(1, ...rows.map(([, value]) => value));
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="text-sm font-semibold text-ink dark:text-white">{title}</h2>
      <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Por cantidad de contratos registrados</p>
      <ul className="mt-6 space-y-4">
        {rows.map(([label, value], index) => <li key={label}>
          <div className="mb-2 flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 text-ink-soft dark:text-carbon-300"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-stone-100 text-[10px] font-semibold text-ink-mute dark:bg-carbon-800 dark:text-carbon-300">{index + 1}</span><span className="truncate">{label}</span></span><strong className="tabular-nums text-ink dark:text-white">{value}</strong></div>
          <div className="h-2 rounded-full bg-stone-100 dark:bg-carbon-800"><div className="h-full rounded-full bg-gold-500" style={{ width: `${value / max * 100}%` }} /></div>
        </li>)}
        {!rows.length && <li className="py-8 text-center text-sm text-ink-mute dark:text-carbon-400">Sin datos en este periodo.</li>}
      </ul>
    </section>
  );
}

function AdvisorAvatar({ src, name }: { src?: string; name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  return src ? <Image src={src} alt={`Foto de ${name}`} width={42} height={42} unoptimized className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-carbon-800" /> : <span aria-label={`Avatar de ${name}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-100 text-xs font-semibold text-gold-800 ring-2 ring-white dark:bg-gold-500/15 dark:text-gold-200 dark:ring-carbon-800">{initials || "A"}</span>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ period?: string; from?: string; to?: string }> }) {
  const session = await requireSession(["admin", "administrativo", "legal", "asesor"]);
  if (session.platformAdmin) {
    const platformAdmin = await getUser(session.username);
    const adminName = platformAdmin?.advisorProfile?.fullName?.trim() || session.name;
    const offices = await listOffices();
    const officeData = await Promise.all(offices.map(async (office) => runWithTenantContext(office.id, async () => {
      const [allContracts, allClosures, users, storageUsage] = await Promise.all([
        listContracts(),
        listClosures(),
        listUsers(),
        getCachedOfficeStorageUsage(office.id).catch((error) => {
          console.error(`No se pudo leer el almacenamiento guardado de ${office.name}:`, error);
          return null;
        }),
      ]);
      const contracts = allContracts.filter((contract) => !contract.officeId || contract.officeId === office.id);
      const closures = allClosures.filter((closure) => closure.officeId === office.id);
      // Solo "revision" espera aprobación interna. "observado" vuelve al asesor
      // para que corrija el contrato y no debe contarse como pendiente de oficina.
      const pendingContracts = contracts.filter((contract) => contract.estado === "revision").length;
      const approvedContracts = contracts.filter((contract) => contract.estado === "firmado").length;
      const rejectedContracts = contracts.filter((contract) => contract.estado === "observado").length;
      const canceledContracts = contracts.filter((contract) => contract.estado === "anulado").length;
      const pendingClosures = closures.filter((closure) => closure.status === "pendiente_revision" || closure.status === "observado").length;
      const officeUsers = users.filter((user) => !user.platformAdmin);
      const usersByUsername = new Map(officeUsers.map((user) => [user.username.toLowerCase(), user]));
      const activities: { id: string; at: string; actor: string; username: string; role: "admin" | "administrativo" | "legal" | "asesor"; office: string; action: string; href: string; hasPhoto: boolean }[] = [];

      const addActivity = (input: { id: string; at: string; by: string; fallbackName: string; action: string; href: string }) => {
        const actor = usersByUsername.get(input.by.toLowerCase());
        if (!actor || !input.at || !Number.isFinite(Date.parse(input.at))) return;
        activities.push({
          id: input.id,
          at: input.at,
          actor: actor.advisorProfile?.fullName || actor.name || input.fallbackName,
          username: actor.username,
          role: actor.role,
          office: office.name,
          action: input.action,
          href: input.href,
          hasPhoto: Boolean(actor.advisorProfile?.photoId && actor.advisorProfile.photoMimeType),
        });
      };

      for (const contract of contracts) {
        for (const [index, entry] of (contract.history ?? []).entries()) {
          const changes = entry.changes ?? [];
          const stateChange = changes.find((change) => /^Cambió estado de (.+) a (.+)$/i.test(change));
          const destination = stateChange?.match(/^Cambió estado de .+ a (.+)$/i)?.[1]?.toLowerCase();
          const actor = usersByUsername.get(entry.by.toLowerCase());
          const isAdvisor = actor?.role === "asesor";
          let action = "Actualizó un contrato";
          if (changes.some((change) => /Contrato creado y enviado a revisión legal/i.test(change))) action = "Creó un contrato";
          else if (destination === "firmado") action = actor?.role === "legal" ? "Legal aprobó un contrato" : "Administración validó un contrato";
          else if (destination === "observado") action = "Observó un contrato";
          else if (destination === "revision") action = isAdvisor ? "Corrigió y reenvió un contrato" : "Revisó un contrato";
          else if (destination === "anulado") action = "Anuló un contrato";
          else if (changes.some((change) => /^Editó /.test(change))) action = isAdvisor ? "Editó un contrato" : "Actualizó datos de un contrato";
          addActivity({ id: `contract:${contract.id}:${entry.at}:${index}`, at: entry.at, by: entry.by, fallbackName: contract.asesorNombre, action, href: `/contratos/${contract.id}` });
        }
      }

      for (const closure of closures) {
        for (const [index, entry] of (closure.history ?? []).entries()) {
          const actor = usersByUsername.get(entry.changedBy.toLowerCase());
          let action = "Revisó un cierre";
          if (entry.status === "pendiente_revision") action = index === 0 ? "Registró un cierre" : entry.notes?.includes("reenvi") ? "Corrigió y reenvió un cierre" : "Actualizó un cierre";
          else if (entry.status === "verificado") action = "Verificó un cierre";
          else if (entry.status === "observado") action = "Observó un cierre";
          else if (entry.status === "rechazado") action = "Rechazó un cierre";
          else if (entry.status === "anulado") action = "Anuló un cierre";
          if (actor?.role === "legal" && entry.status === "verificado") action = "Legal aprobó un cierre";
          addActivity({ id: `closure:${closure.id}:${entry.changedAt}:${index}`, at: entry.changedAt, by: entry.changedBy, fallbackName: closure.registeredByName, action, href: `/cierres/${closure.id}` });
        }
      }

      return {
        summary: {
          id: office.id,
          name: office.name,
          status: office.status,
          closuresEnabled: Boolean(office.closuresEnabled),
          contracts: contracts.length,
          pendingContracts,
          approvedContracts,
          rejectedContracts,
          canceledContracts,
          closures: closures.length,
          pendingClosures,
          users: officeUsers.length,
          storageBytes: storageUsage?.bytes ?? null,
          storageCalculatedAt: storageUsage?.calculatedAt ?? null,
          storageSource: storageUsage?.source ?? null,
        },
        activities,
      };
    })));
    const officeSummaries = officeData.map((data) => data.summary);
    const recentActivities = officeData.flatMap((data) => data.activities).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
    return <PlatformAdminDashboard offices={officeSummaries} adminName={adminName} activities={recentActivities} />;
  }
  return withSessionTenant(session, async () => {
  if (session.role === "asesor") {
    const contracts = await listContracts({ asesor: session.username });
    const [reviewNotifications, readReviewNotificationIds] = await Promise.all([
      Promise.resolve(listAdvisorReviewNotifications(contracts)),
      listReadAdvisorReviewNotifications(session.username),
    ]);
    const office = session.officeId ? await getOffice(session.officeId) : null;
    const advisorClosures = office?.closuresEnabled
      ? (await listClosures()).filter((closure) => closure.registeredBy === session.username)
      : [];
    const closureReviewNotifications = listUnreadClosureReviewNotifications(advisorClosures, session.username);
    return (
      <AdvisorDashboard
        advisorName={session.name}
        contracts={contracts}
        reviewNotifications={reviewNotifications}
        readReviewNotificationIds={readReviewNotificationIds}
        closureReviewNotifications={closureReviewNotifications}
        advisorClosures={office?.closuresEnabled ? advisorClosures : null}
      />
    );
  }
  const query = await searchParams;
  const today = boliviaDate(new Date());
  const currentMonth = `${today.slice(0, 7)}-01`;
  const period = ["week", "month", "year", "custom"].includes(query.period ?? "") ? query.period! : "year";
  const hasCustomRange = Boolean(query.from || query.to);
  const presetFrom = period === "week" ? shiftDate(today, -6) : period === "year" ? `${today.slice(0, 4)}-01-01` : currentMonth;
  let from = isDateInput(query.from) ? query.from : presetFrom;
  let to = isDateInput(query.to) ? query.to : today;
  let rangeError = "";
  if (from > to) {
    rangeError = "La fecha inicial debe ser anterior o igual a la fecha final.";
    from = presetFrom;
    to = today;
  }

  const [allContracts, exchangeRate, users, currencyCatalog] = await Promise.all([listContracts(), getDashboardExchangeRate(), listUsers(), getCurrencyCatalog()]);
  const office = session.officeId ? await getOffice(session.officeId) : null;
  const closuresEnabledForOffice = ["admin", "administrativo"].includes(session.role) && Boolean(office?.closuresEnabled);
  const allClosures = closuresEnabledForOffice ? await listClosures() : [];
  const pendingClosures = allClosures.filter((closure) => closure.status === "pendiente_revision" || closure.status === "observado").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const isInRange = (value?: string) => Boolean(value && boliviaDate(new Date(value)) >= from && boliviaDate(new Date(value)) <= to);
  const createdInRange = allContracts.filter((contract) => isInRange(contract.createdAt));
  const signedInRange = allContracts.filter((contract) => contract.estado === "firmado" && isInRange(getSignedAt(contract)));
  const reviewingInRange = createdInRange.filter((contract) => contract.estado === "revision");
  const bobPerCurrency = new Map(currencyCatalog.filter((currency) => currency.bobPerUnit !== null).map((currency) => [currency.code, currency.bobPerUnit as number]));
  const signedWithoutRate = signedInRange.filter((contract) => !bobPerCurrency.has(contract.moneda)).length;
  const signedBob = signedInRange.reduce((sum, contract) => sum + contract.monto * (bobPerCurrency.get(contract.moneda) ?? 0), 0);
  const signedUsd = signedBob / exchangeRate;
  const comparisonMonths = metricMonths(to.slice(0, 7));
  const monthlyCreated = new Map(comparisonMonths.map((month) => [month, 0]));
  const monthlySigned = new Map(comparisonMonths.map((month) => [month, 0]));
  const monthlyReview = new Map(comparisonMonths.map((month) => [month, 0]));
  const monthlySignedAmount = new Map(comparisonMonths.map((month) => [month, 0]));
  for (const contract of allContracts) {
    const createdMonth = monthKey(contract.createdAt);
    if (createdMonth && monthlyCreated.has(createdMonth)) {
      monthlyCreated.set(createdMonth, (monthlyCreated.get(createdMonth) ?? 0) + 1);
      if (contract.estado === "revision") monthlyReview.set(createdMonth, (monthlyReview.get(createdMonth) ?? 0) + 1);
    }
    if (contract.estado !== "firmado") continue;
    const signedMonth = monthKey(getSignedAt(contract));
    if (!signedMonth || !monthlySigned.has(signedMonth)) continue;
    monthlySigned.set(signedMonth, (monthlySigned.get(signedMonth) ?? 0) + 1);
    monthlySignedAmount.set(signedMonth, (monthlySignedAmount.get(signedMonth) ?? 0) + contract.monto * (bobPerCurrency.get(contract.moneda) ?? 0));
  }
  const createdMetricTrend = comparisonMonths.map((month) => monthlyCreated.get(month) ?? 0);
  const signedMetricTrend = comparisonMonths.map((month) => monthlySigned.get(month) ?? 0);
  const reviewMetricTrend = comparisonMonths.map((month) => monthlyReview.get(month) ?? 0);
  const signedAmountMetricTrend = comparisonMonths.map((month) => monthlySignedAmount.get(month) ?? 0);
  const byStatus = countBy(createdInRange, (contract) => contract.estado);
  const byType = countBy(createdInRange, (contract) => contract.tipo);
  const byAdvisor = countBy(createdInRange, (contract) => contract.asesorNombre);
  const advisorByUsername = new Map(users.filter((user) => user.role === "asesor").map((user) => [user.username, user]));
  const recent = [...createdInRange].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  const totalDays = Math.max(1, dayDistance(from, to) + 1);
  const bucketCount = Math.min(8, totalDays);
  const trend = Array.from({ length: bucketCount }, (_, index) => {
    const startOffset = Math.floor(index * totalDays / bucketCount);
    const endOffset = Math.max(startOffset, Math.floor((index + 1) * totalDays / bucketCount) - 1);
    const start = shiftDate(from, startOffset);
    return { start, end: shiftDate(from, endOffset), label: new Intl.DateTimeFormat("es-BO", { timeZone, day: "2-digit", month: "short" }).format(new Date(`${start}T12:00:00Z`)), created: 0, signed: 0 };
  });
  const bucketFor = (date: string) => {
    const offset = dayDistance(from, date);
    return Math.max(0, Math.min(bucketCount - 1, Math.floor(offset * bucketCount / totalDays)));
  };
  for (const contract of allContracts) {
    if (isInRange(contract.createdAt)) trend[bucketFor(boliviaDate(new Date(contract.createdAt)))].created += 1;
    const signedAt = getSignedAt(contract);
    if (contract.estado === "firmado" && isInRange(signedAt)) trend[bucketFor(boliviaDate(new Date(signedAt!)))].signed += 1;
  }

  const pendingReviewContracts = ["legal", "admin", "administrativo"].includes(session.role)
    ? allContracts.filter((contract) => contract.estado === "revision").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : [];
  const dateRangeLabel = `${new Date(`${from}T12:00:00Z`).toLocaleDateString("es-BO", { timeZone })} – ${new Date(`${to}T12:00:00Z`).toLocaleDateString("es-BO", { timeZone })}`;
  const selectedTab = hasCustomRange ? "custom" : period;
  const periodHref = (value: "week" | "month" | "year") => `/dashboard?period=${value}`;
  const contractsQueueTitle = session.role === "legal" ? "Contratos por revisar" : "Contratos pendientes de aprobación";
  const contractsQueueDescription = session.role === "legal" ? "Pendientes de revisión legal." : "Pendientes de validación administrativa.";

  return (
    <div className={`space-y-5 sm:space-y-6 ${session.role === "admin" || session.role === "administrativo" ? "dashboard-panel-effects" : ""}`}>
      <section className="panel overflow-hidden">
        <div className="flex flex-col gap-5 border-b border-stone-100 px-5 py-5 dark:border-carbon-800 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-700 dark:text-gold-300">Rendimiento operativo</p><h2 className="mt-1 text-lg font-semibold text-ink dark:text-white">Resumen general</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{dateRangeLabel} · datos de contratos</p></div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:justify-end">
            <nav aria-label="Periodo de análisis" className="inline-flex rounded-xl bg-stone-100 p-1 dark:bg-carbon-950">
              {([["week", "Semanal"], ["month", "Mensual"], ["year", "Anual"]] as const).map(([value, label]) => <Link key={value} href={periodHref(value)} aria-current={selectedTab === value ? "page" : undefined} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${selectedTab === value ? "bg-white text-ink shadow-sm dark:bg-carbon-800 dark:text-white" : "text-ink-mute hover:text-ink dark:text-carbon-400 dark:hover:text-white"}`}>{label}</Link>)}
            </nav>
            <a href={`/api/export?format=xlsx&from=${from}&to=${to}`} className="btn-ghost inline-flex items-center justify-center gap-2" aria-label="Exportar el reporte filtrado a Excel"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" /></svg>Exportar XLSX</a>
          </div>
        </div>
        <form method="get" className="flex min-w-0 flex-wrap items-end gap-3 bg-stone-50/70 p-4 dark:bg-carbon-950/50 sm:px-6" autoComplete="off">
          <input type="hidden" name="period" value="custom" />
          <DashboardDateRangePicker from={from} to={to} />
          <button type="submit" className="btn-ghost h-[42px] w-full gap-2 px-5 sm:w-auto"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M7 12h10m-7 6h4" /></svg>Filtrar fechas</button>
          {rangeError && <p role="alert" className="text-sm text-red-600 dark:text-red-300 sm:self-center">{rangeError}</p>}
        </form>
        <div className="grid min-w-0 grid-cols-1 gap-3 p-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Contratos registrados" value={createdInRange.length} sub="Registrados dentro del periodo" kind="documents" trend={{ values: createdMetricTrend, change: monthChange(createdMetricTrend) }} />
          <MetricCard label="Firmados en el periodo" value={signedInRange.length} sub="Según fecha de aprobación legal" kind="signed" trend={{ values: signedMetricTrend, change: monthChange(signedMetricTrend) }} />
          <MetricCard label="En revisión" value={reviewingInRange.length} sub="Pendientes entre los registros del periodo" kind="review" trend={{ values: reviewMetricTrend, change: monthChange(reviewMetricTrend) }} inverseTrend />
          <MetricCard label="Monto firmado" value={`Bs. ${signedBob.toLocaleString("es-BO", { maximumFractionDigits: 2 })}`} sub={signedWithoutRate ? `${signedWithoutRate} contrato(s) excluido(s): divisa sin equivalencia configurada` : "Equivalente consolidado en bolivianos"} kind="money" detail={`USD ${signedUsd.toLocaleString("es-BO", { maximumFractionDigits: 2 })} · T.C. ${exchangeRate.toLocaleString("es-BO", { maximumFractionDigits: 4 })} Bs./USD`} trend={{ values: signedAmountMetricTrend, change: monthChange(signedAmountMetricTrend) }} />
        </div>
      </section>

      <div className={`grid min-w-0 items-stretch gap-4 ${closuresEnabledForOffice ? "xl:grid-cols-3" : "md:grid-cols-2"}`}>
        <PendingContractsPanel contracts={pendingReviewContracts} title={contractsQueueTitle} description={contractsQueueDescription} />
        {closuresEnabledForOffice && <PendingClosuresPanel closures={pendingClosures} />}
        <ContractStatusChart data={byStatus} />
      </div>

      <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.9fr)] 2xl:grid-cols-[minmax(0,1.7fr)_minmax(380px,0.8fr)]">
        <TrendChart data={trend} />
        <section className="panel min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:px-6"><div><h2 className="text-sm font-semibold text-ink dark:text-white">Actividad reciente</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Los últimos cinco contratos registrados en el periodo.</p></div><Link href="/contratos" className="shrink-0 text-sm font-semibold text-gold-700 transition hover:text-gold-600 dark:text-gold-300">Ver contratos →</Link></div>
          <ul className="max-h-[220px] divide-y divide-stone-100 overflow-y-auto [scrollbar-gutter:stable] dark:divide-carbon-800">
            {recent.map((contract) => {
              const advisor = advisorByUsername.get(contract.asesor.toLowerCase());
              const photoId = advisor?.advisorProfile?.photoId;
              const avatar = photoId ? `/api/advisors/${encodeURIComponent(contract.asesor)}/avatar` : undefined;
              return <li key={contract.id} className="flex items-center gap-3 px-5 py-3 transition hover:bg-gold-50/40 dark:hover:bg-carbon-800/40 sm:gap-4 sm:px-6">
                <AdvisorAvatar src={avatar} name={advisor?.advisorProfile?.fullName || contract.asesorNombre} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink dark:text-white">{advisor?.advisorProfile?.fullName || contract.asesorNombre}</p><p className="mt-1 truncate text-xs text-ink-mute dark:text-carbon-400">Registró <Link href={`/contratos/${contract.id}`} className="font-semibold text-gold-700 underline decoration-gold-300 underline-offset-2 dark:text-gold-300">#{contract.id}</Link> · {contract.cliente}</p></div>
                <div className="hidden shrink-0 sm:block"><StateBadge id={contract.estado} /></div>
                <time dateTime={contract.createdAt} className="shrink-0 text-right text-xs tabular-nums text-ink-mute dark:text-carbon-400">{new Date(contract.createdAt).toLocaleDateString("es-BO", { timeZone })}<span className="mt-1 block">{new Date(contract.createdAt).toLocaleTimeString("es-BO", { timeZone, hour: "2-digit", minute: "2-digit" })}</span></time>
              </li>;
            })}
            {!recent.length && <li className="px-5 py-12 text-center text-sm text-ink-mute dark:text-carbon-400">No hay contratos registrados en las fechas seleccionadas.</li>}
          </ul>
        </section>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2"><BarRanking title="Tipos de contrato" data={byType.map(([id, value]) => [typeLabel(id), value])} /><BarRanking title="Contratos por asesor" data={byAdvisor} /></div>
    </div>
  );
  });
}
