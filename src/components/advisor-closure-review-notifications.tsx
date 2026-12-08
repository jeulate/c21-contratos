"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { markClosureReviewNotificationReadAction } from "@/app/actions";
import type { Closure } from "@/lib/closures";
import { closureReferenceCode, getLatestAdvisorReview } from "@/lib/closure-presentation";
import { formatBoliviaDateTime } from "@/lib/format-date-time";

const statePresentation = {
  observado: { label: "Observación", className: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" },
  verificado: { label: "Aprobado", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" },
  rechazado: { label: "Rechazado", className: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200" },
  anulado: { label: "Anulado", className: "bg-stone-200 text-carbon-800 dark:bg-carbon-700 dark:text-carbon-100" },
} as const;

export function AdvisorClosureReviewNotifications({ closures }: { closures: Closure[] }) {
  const router = useRouter();
  const [readIds, setReadIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const allUnread = closures.filter((closure) => !readIds.includes(closure.id));
  const unread = allUnread.slice(0, 3);

  async function openClosure(closure: Closure) {
    if (busyId) return;
    setBusyId(closure.id);
    setError("");
    const result = await markClosureReviewNotificationReadAction(closure.id);
    if ("error" in result && result.error) {
      setError(result.error);
      setBusyId(null);
      return;
    }
    setReadIds((current) => [...current, closure.id]);
    router.push(`/cierres/${closure.id}`);
  }

  return <section aria-label="Actualizaciones de revisión de cierres" aria-live="polite" className="panel overflow-hidden">
    <div className="flex flex-col gap-2 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div><h2 className="text-base font-semibold text-ink dark:text-white">Observaciones de cierres</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Las 3 actualizaciones más recientes; se retiran al abrir el aviso.</p></div>
      <div className="flex items-center gap-3"><span className="text-xs tabular-nums text-ink-mute dark:text-carbon-400">{allUnread.length} pendiente{allUnread.length === 1 ? "" : "s"}</span><Link href="/cierres" className="btn-secondary px-3 py-1.5 text-xs">Ver mis cierres</Link></div>
    </div>
    {error && <p role="alert" className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200 sm:px-6">{error}</p>}
    {unread.length ? <ul className="divide-y divide-stone-100 dark:divide-carbon-800">{unread.map((closure) => {
      const review = getLatestAdvisorReview(closure);
      if (!review) return null;
      const state = statePresentation[review.status as keyof typeof statePresentation];
      return <li key={closure.id}><div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
        <span className={`inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${state.className}`}>{state.label}</span>
        <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink dark:text-white">{closure.transactionType} · {closure.propertyAddress}</span><span className="mt-1 block whitespace-pre-line text-xs text-ink-mute dark:text-carbon-400">{closureReferenceCode(closure.id)} · Inmueble {closure.propertyId}{review.notes ? ` · ${review.notes}` : ""}</span></span>
        <span className="shrink-0 text-xs text-ink-mute dark:text-carbon-400">{review.changedBy}<time dateTime={review.changedAt} className="mt-1 block tabular-nums">{formatBoliviaDateTime(review.changedAt)}</time></span>
        <button type="button" onClick={() => void openClosure(closure)} disabled={busyId !== null} className="btn-secondary inline-flex shrink-0 items-center justify-center gap-2 disabled:opacity-50">{busyId === closure.id ? "Abriendo…" : "Ver cierre"}<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      </div></li>;
    })}</ul> : <div className="px-5 py-9 text-center sm:px-6"><p className="text-sm font-medium text-ink dark:text-white">No tienes actualizaciones de cierres pendientes.</p><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Los avisos aparecerán cuando Administración revise una declaratoria.</p></div>}
    {allUnread.length > unread.length && <div className="border-t border-stone-100 bg-stone-50/60 px-5 py-3 dark:border-carbon-800 dark:bg-carbon-950/40 sm:px-6"><Link href="/cierres" className="text-sm font-semibold text-gold-700 underline decoration-gold-300 underline-offset-4 dark:text-gold-300">Ver las {allUnread.length - unread.length} actualizaciones restantes →</Link></div>}
  </section>;
}
