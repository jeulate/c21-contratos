"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

type OfficeSummary = {
  id: string;
  name: string;
  status: "active" | "inactive";
  closuresEnabled: boolean;
  contracts: number;
  pendingContracts: number;
  approvedContracts: number;
  rejectedContracts: number;
  canceledContracts: number;
  closures: number;
  pendingClosures: number;
  users: number;
  storageBytes: number | null;
  storageCalculatedAt: string | null;
  storageSource: "local" | "bunny" | null;
};

type RecentActivity = {
  id: string;
  at: string;
  actor: string;
  username: string;
  role: "admin" | "administrativo" | "legal" | "asesor";
  office: string;
  action: string;
  href: string;
  hasPhoto: boolean;
};

function percent(part: number, total: number) {
  return total ? Math.round((part / total) * 100) : 0;
}

function formatStorageSize(bytes: number | null) {
  if (bytes === null) return "No disponible";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / (1024 ** unitIndex);
  return `${value.toLocaleString("es-BO", { maximumFractionDigits: unitIndex > 0 ? 2 : 0 })} ${units[unitIndex]}`;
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

function ContractStatusSummary({ office }: { office: OfficeSummary }) {
  const statuses = [
    { label: "Pendientes", value: office.pendingContracts, tone: "text-amber-700 dark:text-amber-300" },
    { label: "Aprobados", value: office.approvedContracts, tone: "text-emerald-700 dark:text-emerald-300" },
    { label: "Observados / rechazados", value: office.rejectedContracts, tone: "text-rose-700 dark:text-rose-300" },
    { label: "Anulados", value: office.canceledContracts, tone: "text-ink-mute dark:text-carbon-300" },
  ];

  return <div className="grid min-w-[260px] grid-cols-2 gap-x-4 gap-y-2" aria-label={`Estados de contratos de ${office.name}`}>
    {statuses.map((status) => <div key={status.label} className="flex items-center justify-between gap-2 text-xs">
      <span className="truncate text-ink-mute dark:text-carbon-400">{status.label}</span>
      <strong className={`tabular-nums ${status.tone}`}>{status.value.toLocaleString("es-BO")}</strong>
    </div>)}
  </div>;
}

const officeColors = ["#BEAF87", "#1f9d77", "#5b8def", "#d76b67", "#a78bfa", "#e79b40", "#42a5c5", "#cf6f9e"];
const roleLabels = { admin: "Administrador", administrativo: "Administrativo", legal: "Legal", asesor: "Asesor" } as const;

function UsersByOffice({ offices }: { offices: OfficeSummary[] }) {
  const total = offices.reduce((sum, office) => sum + office.users, 0);
  let offset = 0;
  const segments = offices.map((office, index) => {
    const start = offset;
    offset += total ? office.users / total * 100 : 0;
    return `${officeColors[index % officeColors.length]} ${start}% ${offset}%`;
  });
  return <section className="panel min-h-[300px] p-5 sm:p-6">
    <h2 className="text-base font-semibold text-ink dark:text-white">Usuarios por oficina</h2>
    <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Distribución de usuarios registrados en cada oficina.</p>
    <div className="mt-6 flex flex-wrap items-center justify-center gap-7 sm:justify-between">
      <div className="relative h-40 w-40 shrink-0 rounded-full" style={{ background: total ? `conic-gradient(${segments.join(",")})` : "conic-gradient(#e7e5e4 0 100%)" }} role="img" aria-label={`${total} usuarios distribuidos en ${offices.length} oficinas`}>
        <div className="absolute inset-[18px] grid place-content-center rounded-full bg-white text-center dark:bg-carbon-900"><strong className="text-2xl tabular-nums text-ink dark:text-white">{total.toLocaleString("es-BO")}</strong><span className="text-[10px] text-ink-mute dark:text-carbon-400">usuarios</span></div>
      </div>
      <ul className="min-w-[150px] flex-1 space-y-3">
        {offices.map((office, index) => <li key={office.id} className="flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 text-ink-soft dark:text-carbon-300"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: officeColors[index % officeColors.length] }} /><span className="truncate">{office.name}</span></span><span className="font-semibold tabular-nums text-ink dark:text-carbon-100">{office.users}</span></li>)}
        {!offices.length && <li className="text-sm text-ink-mute dark:text-carbon-400">No hay oficinas registradas.</li>}
      </ul>
    </div>
  </section>;
}

function RecentActivityList({ activities }: { activities: RecentActivity[] }) {
  return <section className="panel min-h-[300px] overflow-hidden">
    <div className="border-b border-stone-100 px-5 py-5 dark:border-carbon-800 sm:px-6"><h2 className="text-base font-semibold text-ink dark:text-white">Actividad reciente</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Últimos movimientos registrados en las oficinas.</p></div>
    <ul className="divide-y divide-stone-100 dark:divide-carbon-800">
      {activities.map((activity) => {
        const initials = activity.actor.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase("es-BO")).join("");
        return <li key={activity.id} className="flex min-w-0 items-center gap-3 px-5 py-4 sm:px-6">
          {activity.hasPhoto ? <Image src={`/api/advisors/${encodeURIComponent(activity.username)}/avatar`} alt={`Foto de ${activity.actor}`} width={42} height={42} unoptimized className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-carbon-800" /> : <span aria-label={`Avatar de ${activity.actor}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-100 text-xs font-semibold text-gold-800 ring-2 ring-white dark:bg-gold-500/15 dark:text-gold-200 dark:ring-carbon-800">{initials || "U"}</span>}
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink dark:text-white">{activity.actor}</p><p className="mt-1 truncate text-xs text-ink-mute dark:text-carbon-400">{activity.office} · {roleLabels[activity.role]}</p><Link href={activity.href} className="mt-1 inline-block max-w-full truncate text-xs font-medium text-gold-700 underline decoration-gold-300 underline-offset-2 dark:text-gold-300">{activity.action}</Link></div>
          <time dateTime={activity.at} className="shrink-0 text-right text-[11px] tabular-nums text-ink-mute dark:text-carbon-400">{new Date(activity.at).toLocaleDateString("es-BO", { timeZone: "America/La_Paz", day: "2-digit", month: "short" })}<span className="mt-1 block">{new Date(activity.at).toLocaleTimeString("es-BO", { timeZone: "America/La_Paz", hour: "2-digit", minute: "2-digit" })}</span></time>
        </li>;
      })}
      {!activities.length && <li className="px-5 py-12 text-center text-sm text-ink-mute dark:text-carbon-400">Todavía no hay actividad registrada.</li>}
    </ul>
  </section>;
}

export function PlatformAdminDashboard({ offices, adminName, activities }: { offices: OfficeSummary[]; adminName: string; activities: RecentActivity[] }) {
  const [storageByOffice, setStorageByOffice] = useState<Record<string, { bytes: number; calculatedAt: string; source: "local" | "bunny" } | null>>(() => Object.fromEntries(
    offices.map((office) => [office.id, office.storageBytes !== null && office.storageCalculatedAt && office.storageSource
      ? { bytes: office.storageBytes, calculatedAt: office.storageCalculatedAt, source: office.storageSource }
      : null]),
  ));
  const [storageRequest, setStorageRequest] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/platform-admin/storage-usage", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo actualizar el almacenamiento.");
        return response.json() as Promise<{ usage: Record<string, { bytes: number; calculatedAt: string; source: "local" | "bunny" } | null> }>;
      })
      .then((result) => {
        setStorageByOffice((current) => Object.fromEntries(offices.map((office) => [office.id, result.usage[office.id] ?? current[office.id] ?? null])));
        setStorageRequest("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStorageRequest("failed");
      });
    return () => controller.abort();
  }, [offices]);

  const activeCount = offices.filter((office) => office.status === "active").length;
  const totalContracts = offices.reduce((sum, office) => sum + office.contracts, 0);
  const pendingContracts = offices.reduce((sum, office) => sum + office.pendingContracts, 0);
  const totalClosures = offices.reduce((sum, office) => sum + office.closures, 0);
  const pendingClosures = offices.reduce((sum, office) => sum + office.pendingClosures, 0);

  return (
    <div className="dashboard-panel-effects space-y-5 sm:space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700 dark:text-gold-300">Administración global</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white sm:text-3xl">Hola {adminName}</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-mute dark:text-carbon-400">Actividad y pendientes consolidados de las oficinas registradas.</p>
        </div>
      </header>

      <section aria-label="Indicadores globales" className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <NumberCard label="Oficinas creadas" value={offices.length} detail={`${activeCount} activas · ${offices.length - activeCount} inactivas`} icon="offices" />
        <NumberCard label="Contratos registrados" value={totalContracts} detail="Total de todas las oficinas" icon="contracts" tone="blue" />
        <NumberCard label="Contratos pendientes" value={pendingContracts} detail={`${percent(pendingContracts, totalContracts)}% del total · en revisión`} icon="review" tone="amber" />
        <NumberCard label="Cierres pendientes" value={pendingClosures} detail={`${percent(pendingClosures, totalClosures)}% del total · en revisión u observados`} icon="closures" tone="green" />
      </section>

      <div className="grid min-w-0 items-stretch gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,1.15fr)]">
        <UsersByOffice offices={offices} />
        <RecentActivityList activities={activities.slice(0, 3)} />
      </div>

      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-5 dark:border-carbon-800 sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-ink dark:text-white">Rendimiento por oficina</h2>
            <p className="mt-1 max-w-3xl text-xs text-ink-mute dark:text-carbon-400">Pendientes, aprobados y anulados reflejan el estado actual. “Observados / rechazados” cuenta contratos devueltos al asesor para corrección. Los borradores no se incluyen en este resumen; el almacenamiento suma contratos y cierres.</p>
          </div>
          <span className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-ink-soft dark:bg-carbon-800 dark:text-carbon-300">{offices.length} {offices.length === 1 ? "oficina" : "oficinas"}</span>
          <Link href="/empresas" className="btn-ghost inline-flex items-center gap-2">Administrar oficinas <span aria-hidden="true">→</span></Link>
        </div>
        {offices.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] border-collapse text-left">
            <thead className="bg-stone-50 text-[11px] font-semibold uppercase tracking-wide text-ink-mute dark:bg-carbon-950/70 dark:text-carbon-400">
              <tr>
                <th className="px-5 py-3 sm:px-6">Oficina</th>
                <th className="px-5 py-3">Contratos</th>
                <th className="px-5 py-3">Estado de contratos</th>
                <th className="px-5 py-3">Cierres</th>
                <th className="px-5 py-3 sm:px-6">Pendientes de cierre</th>
                <th className="px-5 py-3 sm:px-6">Almacenamiento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-carbon-800">
              {offices.map((office) => {
                const usage = storageByOffice[office.id];
                const isLoading = storageRequest === "loading" && !usage;
                return <tr key={office.id} className="transition hover:bg-gold-50/30 dark:hover:bg-carbon-800/30">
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
                <td className="px-5 py-4"><ContractStatusSummary office={office} /></td>
                <td className="px-5 py-4"><span className="text-lg font-semibold tabular-nums text-ink dark:text-white">{office.closures.toLocaleString("es-BO")}</span></td>
                <td className="px-5 py-4 sm:px-6"><PendingBar pending={office.pendingClosures} total={office.closures} label={`Cierres pendientes en ${office.name}`} /></td>
                <td className="px-5 py-4 sm:px-6">
                  <div className="min-w-36" title={usage?.calculatedAt ? `Calculado ${new Date(usage.calculatedAt).toLocaleString("es-BO", { timeZone: "America/La_Paz" })}` : isLoading ? "Consultando Bunny Storage" : "No se pudo consultar el almacenamiento"}>
                    <p className={`text-sm font-semibold tabular-nums ${usage ? "text-ink dark:text-white" : "text-ink-mute dark:text-carbon-400"}`}>{usage ? formatStorageSize(usage.bytes) : isLoading ? "Consultando…" : "No disponible"}</p>
                    <p className="mt-1 max-w-44 truncate text-[11px] text-ink-mute dark:text-carbon-400">{usage?.source === "bunny" ? "Bunny Storage" : usage?.source === "local" ? "Almacenamiento local" : isLoading ? "Actualizando en segundo plano" : storageRequest === "failed" ? "Sin conexión" : "Fuente sin conexión"}</p>
                  </div>
                </td>
                </tr>;
              })}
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
