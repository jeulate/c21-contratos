"use client";

import { useFormState } from "react-dom";
import { createOfficeAction, updateOfficeSubscriptionAction, type FormState } from "@/app/actions";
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

function OfficeSubscriptionForm({ office }: { office: Office }) {
  const actionWithId = updateOfficeSubscriptionAction.bind(null, office.id);
  const [state, action] = useFormState<FormState, FormData>(actionWithId, {});
  const expired = Boolean(office.subscriptionEndsOn && office.subscriptionEndsOn < new Intl.DateTimeFormat("en-CA", { timeZone: "America/La_Paz" }).format(new Date()));
  const active = office.status === "active" && !expired;
  return <form action={action} className="flex flex-col gap-3 rounded-xl border border-stone-200 p-4 dark:border-carbon-700 lg:flex-row lg:items-end">
    <div className="min-w-0 flex-1"><p className="font-semibold text-ink dark:text-white">{office.name}</p><p className="mt-1 break-all text-xs text-ink-mute dark:text-carbon-400">Carpeta Bunny: <code>{office.storagePrefix}/</code></p><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Creada {new Date(office.createdAt).toLocaleDateString("es-BO", { timeZone: "America/La_Paz" })}</p></div>
    <div><label className="label" htmlFor={`office-status-${office.id}`}>Acceso</label><select id={`office-status-${office.id}`} name="status" className="input min-w-36" defaultValue={office.status}><option value="active">Activo</option><option value="inactive">Inactivo</option></select></div>
    <div><label className="label" htmlFor={`office-expiry-${office.id}`}>Vigente hasta</label><input id={`office-expiry-${office.id}`} name="subscriptionEndsOn" type="date" className="input min-w-40" defaultValue={office.subscriptionEndsOn ?? ""} /></div>
    <div className="flex flex-col gap-2"><span className={`text-xs font-semibold ${active ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-300"}`}>{active ? "Acceso habilitado" : expired ? "Suscripción vencida" : "Acceso suspendido"}</span><SubmitButton>Guardar</SubmitButton></div>
    {(state.error || state.ok) && <p role={state.error ? "alert" : "status"} className={`text-xs ${state.error ? "text-red-600 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{state.error ?? state.ok}</p>}
  </form>;
}

export function OfficeManagement({ offices }: { offices: Office[] }) {
  return <div className="space-y-5">
    <CreateOfficeForm />
    <section className="panel space-y-4 p-5 sm:p-6">
      <div><h2 className="text-sm font-semibold text-ink dark:text-white">Oficinas registradas</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{offices.length} oficina{offices.length === 1 ? "" : "s"} · cada una con datos y almacenamiento separados</p></div>
      {offices.map((office) => <OfficeSubscriptionForm key={office.id} office={office} />)}
    </section>
  </div>;
}
