import type { Contract } from "./contracts";

export const CONTRACT_ACTIVITY_SERIES = [
  { key: "created", label: "Creados", color: "#a28d5b", darkColor: "#d5c28b" },
  { key: "signed", label: "Aprobados", color: "#15805d", darkColor: "#34d399" },
  { key: "canceled", label: "Anulados", color: "#dc2626", darkColor: "#f87171" },
  { key: "observed", label: "Observados", color: "#b56b13", darkColor: "#fbbf24" },
  { key: "reviewing", label: "En revisión", color: "#707175", darkColor: "#d1d1d2" },
] as const;

export type ContractActivityKey = (typeof CONTRACT_ACTIVITY_SERIES)[number]["key"];
export type DashboardPeriod = "year" | "month" | "week" | "day" | "custom";
export type ContractActivityRange = { from: string; to: string; period: DashboardPeriod };
export type ContractActivityPoint = Record<ContractActivityKey, number> & { date: string; label: string };

const timeZone = "America/La_Paz";
const localDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const trackedStates: Record<string, ContractActivityKey> = {
  firmado: "signed", anulado: "canceled", observado: "observed", revision: "reviewing",
};

export function dashboardDateKey(value: Date) {
  return localDateFormat.format(value);
}

export function shiftDashboardDate(value: string, days: number) {
  const date = new Date(value + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isDate(value?: string): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dashboardPeriod(value?: string | null): DashboardPeriod {
  return value === "month" || value === "week" || value === "day" || value === "custom" ? value : "year";
}

export function resolveContractActivityRange(query: { period?: string; from?: string; to?: string }, now = new Date()) {
  const today = dashboardDateKey(now);
  const period = dashboardPeriod(query.period);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  let from = today.slice(0, 4) + "-01-01";
  let to = today.slice(0, 4) + "-12-31";
  if (period === "month" || period === "custom") {
    from = today.slice(0, 7) + "-01";
    to = new Date(Date.UTC(year, month, 0, 12)).toISOString().slice(0, 10);
  }
  if (period === "week") {
    const weekday = new Date(today + "T12:00:00Z").getUTCDay();
    from = shiftDashboardDate(today, -((weekday + 6) % 7));
    to = shiftDashboardDate(from, 6);
  }
  if (period === "day") from = to = today;
  let error = "";
  if (query.from || query.to) {
    if (!isDate(query.from) || !isDate(query.to) || query.from > query.to) {
      error = "Selecciona un periodo válido con la fecha inicial anterior o igual a la final.";
    } else {
      return { from: query.from, to: query.to, period: "custom" as const, error };
    }
  }
  return { from, to, period, error };
}

export function buildContractActivity(contracts: Contract[], range: ContractActivityRange) {
  const { from, to, period } = range;
  const dayCount = Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 86_400_000) + 1;
  const hourly = from === to;
  const monthly = !hourly && (period === "year" || dayCount > 62);
  const dates: string[] = [];
  if (hourly) {
    for (let hour = 0; hour < 24; hour++) dates.push(from + "T" + String(hour).padStart(2, "0"));
  } else if (monthly) {
    let month = from.slice(0, 7);
    while (month <= to.slice(0, 7)) {
      dates.push(month);
      const date = new Date(month + "-01T12:00:00Z");
      date.setUTCMonth(date.getUTCMonth() + 1);
      month = date.toISOString().slice(0, 7);
    }
  } else {
    for (let offset = 0; offset < dayCount; offset++) dates.push(shiftDashboardDate(from, offset));
  }
  const points: ContractActivityPoint[] = dates.map((date) => ({
    date,
    label: hourly ? date.slice(-2) + ":00" : new Intl.DateTimeFormat("es-BO", {
      timeZone, ...(monthly ? { month: "short", ...(from.slice(0, 4) !== to.slice(0, 4) ? { year: "numeric" } : {}) } : { day: "2-digit", month: "short" }),
    }).format(new Date(date + (monthly ? "-01T12:00:00Z" : "T12:00:00Z"))),
    created: 0, signed: 0, canceled: 0, observed: 0, reviewing: 0,
  }));
  const indexes = new Map(dates.map((date, index) => [date, index]));
  const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" });
  for (const contract of contracts) {
    const counted = new Set<string>();
    function count(value: string, key: ContractActivityKey) {
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return;
      const local = dashboardDateKey(date);
      if (local < from || local > to) return;
      const bucket = hourly ? local + "T" + hourFormat.format(date) : monthly ? local.slice(0, 7) : local;
      const index = indexes.get(bucket);
      const eventKey = bucket + ":" + key;
      if (index === undefined || counted.has(eventKey)) return;
      counted.add(eventKey);
      points[index][key] += 1;
    }
    count(contract.createdAt, "created");
    const recordedStates = new Set<string>();
    for (const entry of contract.history ?? []) {
      for (const change of entry.changes ?? []) {
        const state = /^Cambi[óo?\uFFFD] estado de \S+ a (firmado|anulado|observado|revision)$/iu.exec(change)?.[1]?.toLowerCase();
        if (state && trackedStates[state] && Number.isFinite(Date.parse(entry.at))) {
          recordedStates.add(state);
          count(entry.at, trackedStates[state]);
        }
        if (/^Contrato creado y enviado a revisión legal/i.test(change)) {
          recordedStates.add("revision");
          count(entry.at, "reviewing");
        }
      }
    }
    if (trackedStates[contract.estado] && !recordedStates.has(contract.estado)) {
      count(contract.estado === "revision" ? contract.createdAt : contract.updatedAt, trackedStates[contract.estado]);
    }
  }
  return points;
}
