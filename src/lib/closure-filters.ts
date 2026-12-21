import type { Closure, ClosureStatus } from "./closures";
import { closureReferenceCode } from "./closure-presentation";

export type ClosureDateRange = { from: string; to: string };
export type ClosureFilters = { status: "todos" | ClosureStatus; search: string; range?: ClosureDateRange };

const closureStatuses: ReadonlySet<string> = new Set<ClosureStatus>(["pendiente_revision", "observado", "verificado", "rechazado", "anulado"]);

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readClosureDateRange(from: string, to: string): ClosureDateRange | null {
  return isCalendarDate(from) && isCalendarDate(to) && from <= to ? { from, to } : null;
}

export function readClosureFilters(params: URLSearchParams): ClosureFilters | null {
  const status = params.get("status") ?? "todos";
  if (status !== "todos" && !closureStatuses.has(status)) return null;
  const from = params.get("from");
  const to = params.get("to");
  const search = params.get("q") ?? "";

  if (from === null && to === null) return { status: status as ClosureFilters["status"], search };
  const range = readClosureDateRange(from ?? "", to ?? "");
  return range ? { status: status as ClosureFilters["status"], search, range } : null;
}

export function filterClosures(closures: Closure[], { status, search, range }: ClosureFilters) {
  const query = search.trim().toLocaleLowerCase("es");

  return closures.filter((closure) => {
    if (status !== "todos" && closure.status !== status) return false;
    if (range && (closure.closingDate < range.from || closure.closingDate > range.to)) return false;
    if (!query) return true;
    return [
      closureReferenceCode(closure.id), closure.propertyId, closure.propertyAddress,
      closure.captadorName, closure.colocadorName, closure.registeredByName, closure.transactionType,
    ].some((value) => value?.toLocaleLowerCase("es").includes(query));
  });
}
