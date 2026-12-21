"use client";

import { ModalViewport } from "@/components/modal-viewport";
import { useEffect, useRef, useState, useTransition } from "react";
import { useFormState } from "react-dom";
import { createOfficeAction, renameOfficeAction, setOfficeClosuresEnabledAction, updateOfficeSubscriptionAction, type FormState } from "@/app/actions";
import { SubmitButton } from "./submit-button";
import type { Office } from "@/lib/offices";

function CreateOfficeForm() {
  const [state, action] = useFormState<FormState, FormData>(createOfficeAction, {});
  return <form action={action} className="panel grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
    <div className="sm:col-span-2"><h2 className="text-sm font-semibold text-ink dark:text-white">Registrar oficina</h2><p className="mt-1 text-xs leading-5 text-ink-mute dark:text-carbon-400">Se crea un espacio separado y su carpeta propia para documentos en Bunny Storage.</p></div>
    <div><label className="label" htmlFor="office-name">Nombre de la oficina</label><input id="office-name" name="name" className="input" placeholder="Ej.: Oficina Rita Quiroga" minLength={3} maxLength={100} required /></div>
    <div><label className="label" htmlFor="office-expiry">Suscripción vigente hasta (opcional)</label><input id="office-expiry" name="subscriptionEndsOn" type="date" className="input" /></div>
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><SubmitButton>Crear oficina</SubmitButton>{state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{state.error}</p>}{state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}</div>
  </form>;
}

function OfficeRenameForm({ office }: { office: Office }) {
  const actionWithId = renameOfficeAction.bind(null, office.id);
  const [state, action] = useFormState<FormState, FormData>(actionWithId, {});
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (state.ok) setEditing(false);
  }, [state.ok]);
  return <div className="rounded-xl border border-stone-200 px-4 py-3 dark:border-carbon-700">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-ink-mute dark:text-carbon-400">Nombre de la oficina</p><p className="mt-1 font-semibold text-ink dark:text-white">{office.name}</p></div>{!editing && <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => setEditing(true)}>Cambiar nombre</button>}</div>
    {editing && <form action={action} className="mt-3 flex flex-wrap items-end gap-3"><label className="min-w-52 flex-1"><span className="label">Nuevo nombre</span><input name="name" className="input" defaultValue={office.name} minLength={3} maxLength={100} required autoFocus /></label><SubmitButton>Guardar nombre</SubmitButton><button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setEditing(false)}>Cancelar</button></form>}
    {state.error && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-300">{state.error}</p>}{state.ok && <p role="status" className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">{state.ok} Se actualizará automáticamente en las vistas de sus usuarios.</p>}
  </div>;
}

function OfficeSubscriptionForm({ office }: { office: Office }) {
  const actionWithId = updateOfficeSubscriptionAction.bind(null, office.id);
  const [state, action] = useFormState<FormState, FormData>(actionWithId, {});
  const formRef = useRef<HTMLFormElement>(null);
  const statusRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 60_000);
    return () => window.clearInterval(interval);
  }, []);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/La_Paz", year: "numeric", month: "2-digit", day: "2-digit" }).format(clock);
  const expired = Boolean(office.subscriptionEndsOn && office.subscriptionEndsOn < today);
  const active = office.status === "active" && !expired;
  const nextStatus = active ? "inactive" : "active";
  const [year, month, day] = (office.subscriptionEndsOn ?? today).split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  const daysRemaining = office.subscriptionEndsOn
    ? Math.ceil((Date.UTC(year, month - 1, day) - Date.UTC(todayYear, todayMonth - 1, todayDay)) / 86_400_000)
    : null;

  useEffect(() => {
    if (office.status !== "active" || !expired || !statusRef.current || !formRef.current) return;
    statusRef.current.value = "inactive";
    formRef.current.requestSubmit();
  }, [expired, office.status]);

  function confirmAccessChange() {
    if (!statusRef.current || !formRef.current) return;
    statusRef.current.value = nextStatus;
    setConfirming(false);
    formRef.current.requestSubmit();
  }

  return <>
    <form ref={formRef} action={action} className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-stone-200 p-4 dark:border-carbon-700 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end">
      <input ref={statusRef} type="hidden" name="status" defaultValue={office.status} />
      <div className="min-w-0 flex-1"><p className="font-semibold text-ink dark:text-white">{office.name}</p><p className="mt-1 break-all text-xs text-ink-mute dark:text-carbon-400">Carpeta Bunny: <code>{office.storagePrefix}/</code></p><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Creada {new Date(office.createdAt).toLocaleDateString("es-BO", { timeZone: "America/La_Paz" })}</p></div>
      <div><label className="label" htmlFor={`office-expiry-${office.id}`}>Vigente hasta</label><input id={`office-expiry-${office.id}`} name="subscriptionEndsOn" type="date" className="input min-w-40" defaultValue={office.subscriptionEndsOn ?? ""} onChange={() => formRef.current?.requestSubmit()} /><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{daysRemaining === null ? "Sin vencimiento programado" : expired ? "Suscripción vencida" : daysRemaining === 0 ? "Vence hoy" : `Vence en ${daysRemaining} día${daysRemaining === 1 ? "" : "s"}`}</p></div>
      <div className="flex flex-col gap-2">
        <span className={`text-xs font-semibold ${active ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-300"}`}>{active ? "Acceso habilitado" : expired ? "Suscripción vencida" : "Acceso suspendido"}</span>
        <label className="inline-flex cursor-pointer items-center" title={`${active ? "Desactivar" : "Activar"} ${office.name}`}>
          <span className="sr-only">{active ? "Desactivar" : "Activar"} acceso a {office.name}</span>
          <input type="checkbox" role="switch" checked={active} onChange={() => setConfirming(true)} className="peer sr-only" aria-label={`${active ? "Desactivar" : "Activar"} acceso a ${office.name}`} aria-checked={active} />
          <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-carbon-300 transition-colors peer-checked:bg-gold-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-600 dark:bg-carbon-700 dark:peer-checked:bg-gold-500 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
        </label>
      </div>
      {(state.error || state.ok) && <p role={state.error ? "alert" : "status"} className={`text-xs lg:col-span-full ${state.error ? "text-red-600 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{state.error ?? state.ok}</p>}
    </form>
    {confirming && <ModalViewport className="fixed inset-0 z-[110] flex items-center justify-center bg-carbon-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby={`office-access-title-${office.id}`} className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-carbon-700 dark:bg-carbon-900">
        <h3 id={`office-access-title-${office.id}`} className="text-lg font-semibold text-ink dark:text-white">{nextStatus === "active" ? "Activar oficina" : "Desactivar oficina"}</h3>
        <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">
          {nextStatus === "active"
            ? <>¿Confirmas que deseas habilitar <span className="font-medium text-ink dark:text-white">{office.name}</span>? Los usuarios que tenían acceso antes de la suspensión podrán iniciar sesión nuevamente.</>
            : <>¿Confirmas que deseas desactivar <span className="font-medium text-ink dark:text-white">{office.name}</span>? Todos sus usuarios quedarán desactivados y no podrán iniciar sesión hasta reactivar la oficina.</>}
        </p>
        {nextStatus === "active" && expired && <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-300">La suscripción está vencida. Actualiza la fecha de vigencia antes de reactivar la oficina.</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>Cancelar</button>
          <button type="button" className="btn" disabled={nextStatus === "active" && expired} onClick={confirmAccessChange}>Confirmar {nextStatus === "active" ? "activación" : "desactivación"}</button>
        </div>
      </section>
    </ModalViewport>}
  </>;
}

function OfficeClosuresAccess({ office }: { office: Office }) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();
  const enabled = office.closuresEnabled === true;
  function confirmChange() {
    startTransition(async () => {
      const result = await setOfficeClosuresEnabledAction(office.id, !enabled);
      setMessage({ text: result.error ?? result.ok ?? "", error: Boolean(result.error) });
      setConfirming(false);
    });
  }
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 px-4 py-3 dark:bg-carbon-800">
    <div><p className="text-sm font-medium text-ink dark:text-white">Gestión de cierres</p><p className="mt-0.5 text-xs text-ink-mute dark:text-carbon-400">{enabled ? "Disponible para el administrador de esta oficina." : "Módulo no incluido en esta oficina."}</p>{message && <p role={message.error ? "alert" : "status"} className={`mt-1 text-xs ${message.error ? "text-red-600 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{message.text}</p>}</div>
    <label className={`inline-flex items-center gap-2 ${office.status === "active" ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}>
      <span className="text-xs font-semibold text-ink-mute dark:text-carbon-400">{enabled ? "Habilitado" : "Deshabilitado"}</span>
      <input type="checkbox" role="switch" checked={enabled} disabled={office.status !== "active" || isPending} onChange={() => setConfirming(true)} className="peer sr-only" aria-label={`${enabled ? "Deshabilitar" : "Habilitar"} Gestión de cierres para ${office.name}`} />
      <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-carbon-300 transition-colors peer-checked:bg-gold-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-600 dark:bg-carbon-700 dark:peer-checked:bg-gold-500 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
    </label>
    {confirming && <ModalViewport className="fixed inset-0 z-[110] flex items-center justify-center bg-carbon-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby={`closures-access-title-${office.id}`} className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-carbon-700 dark:bg-carbon-900">
        <h3 id={`closures-access-title-${office.id}`} className="text-lg font-semibold text-ink dark:text-white">{enabled ? "Deshabilitar módulo" : "Habilitar Gestión de cierres"}</h3>
        <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">{enabled ? <>El administrador de <span className="font-medium text-ink dark:text-white">{office.name}</span> dejará de acceder a sus cierres mientras el módulo esté deshabilitado. Los registros se conservarán.</> : <>Se habilitará Gestión de cierres para <span className="font-medium text-ink dark:text-white">{office.name}</span>. El equipo administrativo de la oficina podrá revisarlos y gestionarlos.</>}</p>
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>Cancelar</button><button type="button" className="btn" disabled={isPending} onClick={confirmChange}>Confirmar</button></div>
      </section>
    </ModalViewport>}
  </div>;
}

export function OfficeManagement({ offices }: { offices: Office[] }) {
  return <div className="space-y-5">
    <CreateOfficeForm />
    <section className="panel space-y-4 p-5 sm:p-6">
      <div><h2 className="text-sm font-semibold text-ink dark:text-white">Oficinas registradas</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{offices.length} oficina{offices.length === 1 ? "" : "s"} · cada una con datos y almacenamiento separados</p></div>
      {offices.map((office) => <div key={office.id} className="space-y-3"><OfficeRenameForm office={office} /><OfficeSubscriptionForm office={office} /><OfficeClosuresAccess office={office} /></div>)}
    </section>
  </div>;
}
