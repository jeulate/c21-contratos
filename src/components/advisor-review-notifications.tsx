"use client";

import { useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { markAdvisorReviewNotificationReadAction } from "@/app/actions";
import { typeLabel } from "@/lib/contract-types";
import type { AdvisorReviewNotification } from "@/lib/contracts";
import { formatBoliviaDateTime } from "@/lib/format-date-time";

const statusPresentation: Record<AdvisorReviewNotification["status"], { label: string; className: string }> = {
  observado: { label: "Observación", className: "bg-amber-100 text-amber-900 dark:bg-gold-500/15 dark:text-gold-200" },
  respaldo: { label: "Respaldo pendiente", className: "border border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-600 dark:bg-rose-950 dark:text-rose-200" },
  firmado: { label: "Aprobado", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" },
  anulado: { label: "Rechazado", className: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200" },
};

function notificationHref(notification: AdvisorReviewNotification) {
  return `/contratos/${notification.contractId}${notification.status === "respaldo" ? "#respaldo-firmado" : ""}`;
}

export function AdvisorReviewNotifications({
  notifications,
  readNotificationIds,
}: {
  notifications: AdvisorReviewNotification[];
  readNotificationIds: string[];
}) {
  const router = useRouter();
  const [readIds, setReadIds] = useState(() => new Set(readNotificationIds));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const allUnread = notifications.filter((notification) => !readIds.has(notification.id));
  const unread = allUnread.slice(0, 3);

  async function openNotification(event: MouseEvent<HTMLAnchorElement>, notification: AdvisorReviewNotification) {
    event.preventDefault();
    if (busyId) return;
    const previous = readIds;
    setReadIds((current) => new Set(current).add(notification.id));
    setBusyId(notification.id);
    setError("");
    try {
      await markAdvisorReviewNotificationReadAction(notification.id);
      router.push(notificationHref(notification));
    } catch {
      setReadIds(previous);
      setError("No se pudo actualizar el aviso. Intenta nuevamente.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Actualizaciones de revisión de contratos" aria-live="polite" className="panel overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-ink dark:text-white">Observaciones de contratos</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Las 3 actualizaciones más recientes, una por contrato.</p>
        </div>
        <div className="flex items-center gap-3"><span className="text-xs tabular-nums text-ink-mute dark:text-carbon-400">{allUnread.length} pendiente{allUnread.length === 1 ? "" : "s"}</span><Link href="/contratos" className="btn-secondary px-3 py-1.5 text-xs">Ver contratos</Link></div>
      </div>

      {error && <p role="alert" className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200 sm:px-6">{error}</p>}

      {unread.length ? <ul className="divide-y divide-stone-100 dark:divide-carbon-800">
        {unread.map((notification) => {
          const status = statusPresentation[notification.status];
          const href = notificationHref(notification);
          return <li key={notification.id}>
            <a
              href={href}
              aria-disabled={busyId === notification.id}
              onClick={(event) => void openNotification(event, notification)}
              className="flex flex-col gap-3 px-5 py-4 transition hover:bg-gold-50/40 dark:hover:bg-carbon-800/40 sm:flex-row sm:items-center sm:gap-5 sm:px-6"
            >
              <span className={`inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink dark:text-white">{typeLabel(notification.contractType)} · {notification.client}</span>
                <span className="mt-1 block whitespace-pre-line text-xs text-ink-mute dark:text-carbon-400">Contrato #{notification.contractId}{notification.message ? ` · ${notification.message}` : ""}</span>
              </span>
              <span className="shrink-0 text-xs text-ink-mute dark:text-carbon-400">{notification.by}<time dateTime={notification.at} className="mt-1 block tabular-nums">{formatBoliviaDateTime(notification.at)}</time></span>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-gold-700 dark:text-gold-300">Ver contrato<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            </a>
          </li>;
        })}
      </ul> : <div className="px-5 py-9 text-center sm:px-6">
        <p className="text-sm font-medium text-ink dark:text-white">No tienes actualizaciones pendientes.</p>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Las revisiones y los recordatorios de respaldo aparecerán aquí.</p>
      </div>}
      {allUnread.length > unread.length && <div className="border-t border-stone-100 bg-stone-50/60 px-5 py-3 dark:border-carbon-800 dark:bg-carbon-950/40 sm:px-6"><Link href="/contratos" className="text-sm font-semibold text-gold-700 underline decoration-gold-300 underline-offset-4 dark:text-gold-300">Ver las {allUnread.length - unread.length} actualizaciones restantes →</Link></div>}
    </section>
  );
}
