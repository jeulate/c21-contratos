import type { Closure, ClosureStatus } from "@/lib/closures";

export function closureReferenceCode(id: string) {
  return `C21-${id.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
}

const advisorReviewStatuses: ClosureStatus[] = ["observado", "verificado", "rechazado", "anulado"];

export function getLatestAdvisorReview(closure: Closure) {
  return [...closure.history].reverse().find((entry) => advisorReviewStatuses.includes(entry.status));
}
