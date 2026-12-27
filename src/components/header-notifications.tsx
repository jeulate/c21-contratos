"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { readHeaderNotificationAction } from "@/app/actions";
import { formatBoliviaDateTime } from "@/lib/format-date-time";
import type { HeaderNotification } from "@/lib/header-notifications";

const tones = {
  gold: "border-gold-300 bg-gold-50 text-gold-700 dark:border-gold-300/35 dark:bg-gold-500/15 dark:text-gold-100",
  green: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200",
  red: "border-red-300 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200",
};

export function HeaderNotifications({ notifications, officeId, officeName }: { notifications: HeaderNotification[]; officeId: string; officeName?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const panelId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [position, setPosition] = useState({ top: 0, right: 12, width: 384, maxHeight: 480 });
  const unread = notifications.filter((item) => !dismissed.includes(item.id));

  const preview = unread.slice(0, 6);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const align = () => {
      const rect = button.current?.getBoundingClientRect();
      const header = button.current?.closest("header")?.getBoundingClientRect();
      if (!rect) return;
      const top = Math.min((header?.bottom ?? rect.bottom) + 8, window.innerHeight - 120);
      const width = Math.min(384, window.innerWidth - 24);
      const right = Math.min(Math.max(12, window.innerWidth - rect.right), window.innerWidth - width - 12);
      setPosition({ top: Math.max(12, top), right, width, maxHeight: Math.min(560, Math.max(100, window.innerHeight - top - 12)) });
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !panel.current?.contains(event.target) && !button.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); button.current?.focus(); }
    };
    align();
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    window.addEventListener("resize", align);
    window.addEventListener("scroll", align, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", align);
      window.removeEventListener("scroll", align, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function select(notification: HeaderNotification) {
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
      setDismissed((current) => [...current, notification.id]);
      setOpen(false);
      router.push(result.href);
    } catch {
      setError("No se pudo abrir el aviso. Vuelve a intentarlo.");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return <>
    <button ref={button} type="button" aria-label={`Notificaciones: ${unread.length} sin leer`} aria-expanded={open} aria-controls={open ? panelId : undefined} aria-haspopup="dialog"
      onClick={() => { setOpen((value) => !value); setError(""); if (!open) router.refresh(); }}
      className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-white/50 text-ink-mute shadow-sm transition hover:border-gold-400 hover:text-gold-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-white/10 dark:bg-white/5 dark:text-carbon-300 dark:hover:text-gold-100">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {unread.length > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid min-h-5 min-w-5 place-items-center rounded-full border-2 border-white bg-red-600 px-1 text-[10px] font-bold leading-4 text-white dark:border-carbon-900">{unread.length > 99 ? "99+" : unread.length}</span>}
    </button>
    {open && createPortal(<div ref={panel} id={panelId} role="dialog" aria-label="Notificaciones" style={position}
      onBlur={(event) => { if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget) && !button.current?.contains(event.relatedTarget)) setOpen(false); }}
      className="fixed z-[80] flex flex-col overflow-hidden rounded-2xl border border-stone-200/80 bg-white/95 text-ink shadow-[0_18px_60px_-12px_rgba(0,0,0,0.28)] backdrop-blur-xl dark:border-white/10 dark:bg-carbon-900/95 dark:text-white">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-stone-100 px-4 py-4 dark:border-white/10">
        <div className="min-w-0"><h2 className="font-semibold">Notificaciones <span className="ml-1 text-xs font-normal text-ink-mute dark:text-carbon-300">({unread.length})</span></h2><p className="mt-1 truncate text-xs text-ink-mute dark:text-carbon-300">{officeName || "Oficina activa"}</p></div>
        <button type="button" onClick={() => { setOpen(false); button.current?.focus(); }} aria-label="Cerrar notificaciones" className="rounded-lg p-1.5 text-ink-mute hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:text-carbon-300 dark:hover:bg-white/10"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" /></svg></button>
      </div>
      {error && <p role="alert" className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200">{error}</p>}
      <div className="notification-scrollbar min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]" aria-busy={pending !== null}>
        {unread.length ? <ul className="divide-y divide-stone-100 dark:divide-white/10">{preview.map((notification) => <li key={notification.id}>
          <button type="button" disabled={pending !== null} onClick={() => void select(notification)} className="flex w-full gap-3 px-4 py-4 text-left transition hover:bg-gold-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-500 disabled:cursor-wait disabled:opacity-60 dark:hover:bg-white/5">
            <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${tones[notification.tone]}`}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">{notification.kind.startsWith("contract") ? <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></> : <><path d="M12 3v18M16 7H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H8M5 3h14" /></>}</svg></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{pending === notification.id ? "Abriendo…" : notification.title}</span><span className="mt-1 block break-words text-xs leading-relaxed text-ink-mute dark:text-carbon-200">{notification.description}</span><span className="mt-2 block break-words text-xs text-ink-mute dark:text-carbon-400">{notification.by && `Por ${notification.by} · `}<time dateTime={notification.at}>{formatBoliviaDateTime(notification.at)}</time></span></span>
          </button>
        </li>)}</ul> : <div className="px-6 py-10 text-center"><p className="text-sm font-medium">Estás al día</p><p className="mt-2 text-xs text-ink-mute dark:text-carbon-300">No tienes notificaciones pendientes en esta oficina.</p></div>}
      </div>
      <div className="shrink-0 space-y-3 border-t border-stone-100 px-4 py-3 dark:border-white/10">
        <p className="text-xs text-ink-mute dark:text-carbon-300">{unread.length > preview.length ? `Mostrando ${preview.length} de ${unread.length} avisos sin leer.` : "Selecciona un aviso para abrirlo y marcarlo como leído."}</p>
        <Link href="/notificaciones" onClick={() => setOpen(false)} className="btn-ghost flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500">Ver todas las notificaciones<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-5-5 5 5-5 5" /></svg></Link>
      </div>
    </div>, document.body)}
  </>;
}
