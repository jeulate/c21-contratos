"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFormState } from "react-dom";
import { changeOfficeClosureStatus, createOfficeClosure, type FormState } from "@/app/actions";
import type { Closure, ClosureStatus } from "@/lib/closures";
import { SubmitButton } from "@/components/submit-button";

const statusLabel: Record<ClosureStatus, string> = { pendiente: "Pendiente de verificación", verificado: "Verificado", observado: "Observado", anulado: "Anulado" };
const amount = (value: number, currency: string) => new Intl.NumberFormat("es-BO", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
const date = (value: string) => new Intl.DateTimeFormat("es-BO", { dateStyle: "medium", timeZone: "America/La_Paz" }).format(new Date(`${value}T12:00:00-04:00`));

function NewClosureForm() {
  const [state, action] = useFormState<FormState, FormData>(createOfficeClosure, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.revision) return;
    formRef.current?.reset();
    formRef.current?.closest("details")?.removeAttribute("open");
  }, [state.revision]);
  return <form ref={formRef} action={action} className="panel grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
    <div className="sm:col-span-2 lg:col-span-3"><h2 className="text-sm font-semibold text-ink dark:text-white">Registrar cierre</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">El registro quedará pendiente de verificación dentro de esta oficina.</p></div>
    <div><label className="label" htmlFor="closure-date">Fecha del cierre</label><input id="closure-date" name="date" type="date" className="input" required /></div>
    <div><label className="label" htmlFor="closure-ref">Identificador de operación</label><input id="closure-ref" name="transactionId" className="input" placeholder="Ej.: CIERRE-2026-001" required maxLength={80} /></div>
    <div><label className="label" htmlFor="closure-type">Tipo de operación</label><select id="closure-type" name="type" className="input" defaultValue="venta"><option value="venta">Venta</option><option value="alquiler">Alquiler</option><option value="anticretico">Anticrético</option></select></div>
    <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor="closure-property">Dirección del inmueble</label><input id="closure-property" name="propertyAddress" className="input" required maxLength={240} /></div>
    <div><label className="label" htmlFor="closure-captador">Asesor captador</label><input id="closure-captador" name="captador" className="input" required maxLength={120} /></div>
    <div><label className="label" htmlFor="closure-colocador">Asesor colocador (opcional)</label><input id="closure-colocador" name="colocador" className="input" maxLength={120} /></div>
    <div><label className="label" htmlFor="closure-client">Cliente / vendedor</label><input id="closure-client" name="clientName" className="input" required maxLength={120} /></div>
    <div><label className="label" htmlFor="closure-phone">Teléfono de contacto</label><input id="closure-phone" name="clientPhone" type="tel" className="input" maxLength={40} /></div>
    <div><label className="label" htmlFor="closure-amount">Monto de operación</label><input id="closure-amount" name="amount" type="number" step="0.01" min="0.01" className="input" required /></div>
    <div><label className="label" htmlFor="closure-currency">Moneda</label><select id="closure-currency" name="currency" className="input" defaultValue="BOB"><option value="BOB">BOB · Bolivianos</option><option value="USD">USD · Dólares</option></select></div>
    <div><label className="label" htmlFor="closure-commission">Comisión (%)</label><input id="closure-commission" name="commissionPercent" type="number" step="0.01" min="0" max="100" className="input" defaultValue="0" required /></div>
    <div><label className="label" htmlFor="closure-rate">Tipo de cambio (opcional)</label><input id="closure-rate" name="exchangeRate" type="number" step="0.0001" min="0.0001" className="input" /></div>
    <div><label className="label" htmlFor="closure-exclusivity">Referencia / exclusividad (opcional)</label><input id="closure-exclusivity" name="exclusivity" className="input" maxLength={120} /></div>
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3"><SubmitButton>Registrar cierre</SubmitButton>{state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{state.error}</p>}{state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}</div>
  </form>;
}

function ClosureStatusEditor({ closure }: { closure: Closure }) {
  const [status, setStatus] = useState<ClosureStatus>(closure.status);
  const [notes, setNotes] = useState(closure.notes ?? "");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  return <div className="mt-4 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-[minmax(12rem,0.45fr)_minmax(14rem,1fr)_auto] sm:items-end dark:border-carbon-800">
    <div><label className="label" htmlFor={`closure-status-${closure.id}`}>Estado</label><select id={`closure-status-${closure.id}`} className="input" value={status} onChange={(event) => setStatus(event.target.value as ClosureStatus)}><option value="pendiente">Pendiente de verificación</option><option value="verificado">Verificado</option><option value="observado">Observado</option><option value="anulado">Anulado</option></select></div>
    <div><label className="label" htmlFor={`closure-notes-${closure.id}`}>Nota / motivo</label><input id={`closure-notes-${closure.id}`} className="input" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} /></div>
    <button type="button" className="btn" disabled={pending || status === closure.status && notes === (closure.notes ?? "")} onClick={() => startTransition(async () => { const result = await changeOfficeClosureStatus(closure.id, status, notes); setMessage(result.error ?? result.ok ?? ""); })}>{pending ? "Guardando…" : "Guardar estado"}</button>
    {message && <p role="status" className="text-xs text-ink-mute dark:text-carbon-400 sm:col-span-full">{message}</p>}
  </div>;
}

export function ClosureManagement({ closures }: { closures: Closure[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ClosureStatus | "todas">("todas");
  const [selectedId, setSelectedId] = useState(closures[0]?.id ?? "");
  const visibleClosures = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es");
    return closures.filter((closure) => {
      const matchesStatus = statusFilter === "todas" || closure.status === statusFilter;
      const searchable = [closure.transactionId, closure.propertyAddress, closure.clientName, closure.captador, closure.colocador ?? ""].join(" ").toLocaleLowerCase("es");
      return matchesStatus && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
  }, [closures, query, statusFilter]);
  useEffect(() => {
    if (!visibleClosures.some((closure) => closure.id === selectedId)) setSelectedId(visibleClosures[0]?.id ?? "");
  }, [selectedId, visibleClosures]);
  const selectedClosure = visibleClosures.find((closure) => closure.id === selectedId) ?? null;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold text-ink dark:text-white">Gestión de cierres</h2><p className="mt-1 max-w-3xl text-sm text-ink-mute dark:text-carbon-400">Registra operaciones de tu oficina, consulta su estado y conserva el motivo de cada observación. Los datos de otras oficinas permanecen aislados.</p></div><details className="group"><summary className="btn list-none cursor-pointer">+ Registrar cierre</summary><div className="fixed inset-0 z-[80] overflow-y-auto bg-carbon-950/60 p-4 backdrop-blur-sm"><div className="mx-auto my-5 max-w-5xl"><div className="mb-3 flex justify-end"><button type="button" className="btn-ghost" onClick={(event) => { const details = event.currentTarget.closest("details"); details?.removeAttribute("open"); }}>Cerrar</button></div><NewClosureForm /></div></div></details></header>
    <section className="panel grid min-h-[640px] overflow-hidden lg:grid-cols-[minmax(18rem,0.72fr)_minmax(0,1.7fr)]">
      <aside className="flex min-h-0 flex-col border-b border-stone-200 dark:border-carbon-800 lg:border-b-0 lg:border-r">
        <div className="border-b border-stone-100 p-4 dark:border-carbon-800"><div className="flex items-center justify-between"><h3 className="font-semibold text-ink dark:text-white">Cierres</h3><span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-ink-mute dark:bg-carbon-800 dark:text-carbon-400">{visibleClosures.length} / {closures.length}</span></div>
          <label className="sr-only" htmlFor="closure-search">Buscar cierres</label><input id="closure-search" value={query} onChange={(event) => setQuery(event.target.value)} className="input mt-3" placeholder="Buscar operación, cliente, asesor…" />
          <label className="sr-only" htmlFor="closure-filter-status">Filtrar por estado</label><select id="closure-filter-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as ClosureStatus | "todas")} className="input mt-2"><option value="todas">Todos los estados</option><option value="pendiente">Pendiente de verificación</option><option value="verificado">Verificado</option><option value="observado">Observado</option><option value="anulado">Anulado</option></select>
        </div>
        <div className="max-h-[520px] divide-y divide-stone-100 overflow-y-auto dark:divide-carbon-800 lg:max-h-none lg:flex-1">
          {visibleClosures.length === 0 ? <p className="px-4 py-10 text-center text-sm text-ink-mute dark:text-carbon-400">{closures.length ? "No hay cierres que coincidan con la búsqueda." : "Todavía no hay cierres registrados."}</p> : visibleClosures.map((closure) => <button type="button" key={closure.id} onClick={() => setSelectedId(closure.id)} aria-current={closure.id === selectedId ? "true" : undefined} className={`block w-full border-l-2 px-4 py-4 text-left transition hover:bg-stone-50 dark:hover:bg-carbon-800 ${closure.id === selectedId ? "border-gold-600 bg-gold-50/60 dark:border-gold-400 dark:bg-carbon-800" : "border-transparent"}`}>
            <div className="flex items-start justify-between gap-2"><span className="truncate text-sm font-semibold text-ink dark:text-white">{closure.transactionId}</span><time className="shrink-0 text-[11px] text-ink-mute dark:text-carbon-400">{date(closure.date)}</time></div>
            <p className="mt-1 truncate text-xs text-ink-soft dark:text-carbon-300">{closure.clientName} · {closure.propertyAddress}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="truncate text-xs text-ink-mute dark:text-carbon-400">{closure.type} · {closure.captador}</span><span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-ink-soft dark:bg-carbon-700 dark:text-carbon-300">{statusLabel[closure.status]}</span></div>
          </button>)}
        </div>
      </aside>
      <div className="min-w-0 p-4 sm:p-6">
        {!selectedClosure ? <div className="grid h-full min-h-64 place-items-center text-center"><div><p className="font-medium text-ink dark:text-white">Selecciona un cierre</p><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">El detalle de la operación aparecerá aquí.</p></div></div> : <article>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-5 dark:border-carbon-800"><div><p className="text-xs font-semibold uppercase tracking-wide text-ink-mute dark:text-carbon-400">Detalle del cierre</p><h3 className="mt-1 text-xl font-semibold text-ink dark:text-white">{selectedClosure.transactionId}</h3><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{date(selectedClosure.date)} · {selectedClosure.type}</p></div><span className="rounded-full bg-gold-50 px-3 py-1.5 text-xs font-semibold text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">{statusLabel[selectedClosure.status]}</span></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[
            ["Inmueble", selectedClosure.propertyAddress], ["Cliente / vendedor", selectedClosure.clientName], ["Teléfono", selectedClosure.clientPhone || "Sin dato"], ["Asesor captador", selectedClosure.captador], ["Asesor colocador", selectedClosure.colocador || "Sin asignar"], ["Monto", amount(selectedClosure.amount, selectedClosure.currency)], ["Comisión", `${selectedClosure.commissionPercent}%`], ["Tipo de cambio", selectedClosure.exchangeRate ? selectedClosure.exchangeRate.toString() : "Sin dato"], ["Exclusividad", selectedClosure.exclusivity || "Sin dato"],
          ].map(([label, value]) => <div key={label} className="rounded-xl bg-stone-50 p-3 dark:bg-carbon-800"><p className="text-xs text-ink-mute dark:text-carbon-400">{label}</p><p className="mt-1 break-words text-sm font-medium text-ink dark:text-carbon-100">{value}</p></div>)}</div>
          <div className="mt-6"><h4 className="text-sm font-semibold text-ink dark:text-white">Verificación del cierre</h4><ClosureStatusEditor key={selectedClosure.id} closure={selectedClosure} /></div>
          <section className="mt-6 border-t border-stone-100 pt-5 dark:border-carbon-800"><h4 className="text-sm font-semibold text-ink dark:text-white">Actividad</h4><ol className="mt-3 space-y-3">{[...selectedClosure.history].reverse().map((entry, index) => <li key={`${entry.changedAt}-${index}`} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-600 dark:bg-gold-400" /><div><p className="text-sm font-medium text-ink dark:text-carbon-100">{statusLabel[entry.status]}</p><p className="mt-0.5 text-xs text-ink-mute dark:text-carbon-400">{entry.changedBy} · {new Intl.DateTimeFormat("es-BO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/La_Paz" }).format(new Date(entry.changedAt))}</p>{entry.notes && <p className="mt-1 text-sm text-ink-soft dark:text-carbon-300">{entry.notes}</p>}</div></li>)}</ol></section>
        </article>}
      </div>
    </section>
  </div>;
}
