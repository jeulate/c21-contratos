"use client";

import { useEffect, useRef, useState, useTransition } from "react";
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
  useEffect(() => { if (state.revision) formRef.current?.reset(); }, [state.revision]);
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
  return <div className="space-y-5">
    <header><h2 className="text-lg font-semibold text-ink dark:text-white">Gestión de cierres</h2><p className="mt-1 max-w-3xl text-sm text-ink-mute dark:text-carbon-400">Registra operaciones de tu oficina, consulta su estado y conserva el motivo de cada observación. Los datos de otras oficinas permanecen aislados.</p></header>
    <NewClosureForm />
    <section className="panel space-y-4 p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold text-ink dark:text-white">Cierres registrados</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{closures.length} registro{closures.length === 1 ? "" : "s"}</p></div></div>
      {closures.length === 0 ? <div className="rounded-xl bg-stone-50 px-4 py-10 text-center text-sm text-ink-mute dark:bg-carbon-800 dark:text-carbon-400">Todavía no hay cierres registrados.</div> : closures.map((closure) => <article key={closure.id} className="rounded-xl border border-stone-200 p-4 dark:border-carbon-700">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-ink dark:text-white">{closure.transactionId} <span className="font-normal text-ink-mute dark:text-carbon-400">· {closure.type}</span></p><p className="mt-1 text-sm text-ink-soft dark:text-carbon-300">{closure.propertyAddress}</p><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{date(closure.date)} · {closure.clientName} · Captador: {closure.captador}{closure.colocador ? ` · Colocador: ${closure.colocador}` : ""}</p></div><div className="text-right"><span className="rounded-full bg-gold-50 px-2.5 py-1 text-xs font-semibold text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">{statusLabel[closure.status]}</span><p className="mt-2 font-semibold text-ink dark:text-white">{amount(closure.amount, closure.currency)}</p><p className="text-xs text-ink-mute dark:text-carbon-400">Comisión {closure.commissionPercent}%</p></div></div>
        {closure.history.length > 0 && <details className="mt-3 text-xs text-ink-mute dark:text-carbon-400"><summary className="cursor-pointer font-medium">Historial de estados ({closure.history.length})</summary><ul className="mt-2 space-y-1 pl-4">{closure.history.map((entry, index) => <li key={`${entry.changedAt}-${index}`}>{statusLabel[entry.status]} · {entry.changedBy} · {new Intl.DateTimeFormat("es-BO", { dateStyle: "short", timeStyle: "short", timeZone: "America/La_Paz" }).format(new Date(entry.changedAt))}{entry.notes ? ` · ${entry.notes}` : ""}</li>)}</ul></details>}
        <ClosureStatusEditor closure={closure} />
      </article>)}
    </section>
  </div>;
}
