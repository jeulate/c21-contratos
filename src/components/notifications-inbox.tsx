"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { readHeaderNotificationAction } from "@/app/actions";
import { formatBoliviaDateTime } from "@/lib/format-date-time";
import type { HeaderNotification } from "@/lib/header-notifications";

const pageSize = 20;
const tones = {
  gold: "border-gold-300 bg-gold-50 text-gold-700 dark:border-gold-300/35 dark:bg-gold-500/15 dark:text-gold-100",
  green: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200",
  red: "border-red-300 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200",
};
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function NotificationsInbox({ notifications, officeId, officeName }: { notifications: HeaderNotification[]; officeId: string; officeName?: string }) {
  const router = useRouter();
  const busy = useRef(false);
  const [filter, setFilter] = useState<"all" | "contract" | "closure">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [dismissed, setDismissed] = useState<string[]>([]);
  const unread = useMemo(() => notifications.filter((item) => !dismissed.includes(item.id)), [notifications, dismissed]);
  const filtered = unread.filter((item) => (filter === "all" || item.kind.startsWith(filter)) && normalize(`${item.title} ${item.description} ${item.by}`).includes(normalize(query.trim())));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  const counts = { all: unread.length, contract: unread.filter((item) => item.kind.startsWith("contract")).length, closure: unread.filter((item) => item.kind.startsWith("closure")).length };

  async function open(notification: HeaderNotification) {
    if (busy.current) return;
    busy.current = true;
    setPending(notification.id);
    setError("");
    try {
      const result = await readHeaderNotificationAction(officeId, notification.id);
      if (result.error || !result.href) {
        setError(result.error || "No se pudo abrir el aviso.");
        router.refresh();
        return;
      }
      setDismissed((items) => [...items, notification.id]);
      router.push(result.href);
    } catch {
      setError("No se pudo abrir el aviso. Vuelve a intentarlo.");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return <section className="panel min-w-0 overflow-hidden" aria-label="Bandeja de notificaciones">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 px-5 py-5 dark:border-white/10 sm:px-6">
      <div className="min-w-0"><h2 className="break-words text-lg font-semibold text-ink dark:text-white">Pendientes de {officeName || "tu oficina"}</h2><p className="mt-2 text-sm text-ink-mute dark:text-carbon-300">Selecciona un aviso para abrir el registro y marcarlo como leído.</p></div>
      <span className="shrink-0 rounded-full border border-gold-300 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-gold-700 dark:border-gold-300/35 dark:bg-gold-500/15 dark:text-gold-100" role="status">{unread.length} sin leer</span>
    </div>
    <div className="flex flex-col gap-4 border-b border-stone-100 bg-stone-50/60 p-4 dark:border-white/10 dark:bg-black/10 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar notificaciones">
        {([["all", "Todas"], ["contract", "Contratos"], ["closure", "Cierres"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(1); }} className={`rounded-xl border px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 ${filter === value ? "border-gold-400 bg-gold-100 text-gold-700 dark:border-gold-300/50 dark:bg-gold-500/20 dark:text-gold-100" : "border-stone-200 bg-white text-ink-mute hover:border-gold-300 dark:border-white/10 dark:bg-white/5 dark:text-carbon-300"}`}>{label} <span className="ml-1 text-xs tabular-nums">{counts[value]}</span></button>)}
      </div>
      <label className="block min-w-0 text-xs font-medium text-ink-mute dark:text-carbon-300 lg:w-80"><span>Buscar notificación</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Código, nombre o descripción" className="mt-1.5 block w-full min-w-0 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-400 focus:ring-2 focus:ring-gold-500/20 dark:border-white/10 dark:bg-carbon-900 dark:text-white" /></label>
    </div>
    {error && <p role="alert" className="border-b border-red-200 bg-red-50 px-5 py-3 text-sm text-red-800 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200">{error}</p>}
    <ul className="divide-y divide-stone-100 dark:divide-white/10" aria-busy={pending !== null}>
      {visible.map((notification) => <li key={notification.id}>
        <button type="button" disabled={pending !== null} onClick={() => void open(notification)} className="flex w-full items-start gap-3 px-4 py-5 text-left transition hover:bg-gold-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-500 disabled:cursor-wait disabled:opacity-60 dark:hover:bg-white/5 sm:gap-4 sm:px-6">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${tones[notification.tone]}`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">{notification.kind.startsWith("contract") ? <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></> : <><circle cx="12" cy="12" r="9" /><path d="M12 6v12m3-9H10a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H9" /></>}</svg></span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><span className="block text-sm font-semibold text-ink dark:text-white">{pending === notification.id ? "Abriendo…" : notification.title}</span><span className="mt-1.5 block text-sm leading-relaxed text-ink-mute dark:text-carbon-200">{notification.description}</span><span className="mt-2 block text-xs text-ink-mute dark:text-carbon-400">{notification.by && `Por ${notification.by} · `}<time dateTime={notification.at}>{formatBoliviaDateTime(notification.at)}</time></span></span>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="mt-2 h-4 w-4 shrink-0 text-gold-700 dark:text-gold-300"><path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" /></svg>
        </button>
      </li>)}
      {!visible.length && <li className="px-5 py-12 text-center"><p className="font-semibold text-ink dark:text-white">{unread.length ? "No hay resultados para estos filtros" : "Estás al día"}</p><p className="mt-2 text-sm text-ink-mute dark:text-carbon-300">{unread.length ? "Prueba otra búsqueda o selecciona Todas." : "No tienes notificaciones pendientes en esta oficina."}</p></li>}
    </ul>
    <nav aria-label="Paginación de notificaciones" className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 px-4 py-4 dark:border-white/10 sm:px-6">
      <p className="text-xs text-ink-mute dark:text-carbon-300" aria-live="polite">Mostrando {filtered.length ? start + 1 : 0}–{start + visible.length} de {filtered.length}</p>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className="btn-ghost px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button><span className="text-xs tabular-nums text-ink-mute dark:text-carbon-300">Página {currentPage} de {pages}</span><button type="button" className="btn-ghost px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-40" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Siguiente</button></div>
    </nav>
  </section>;
}
