"use client";

import { ModalViewport } from "@/components/modal-viewport";
import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import { deleteCurrencyDefinitionAction, saveAdvisorCurrencyChangeAllowedAction, saveContractCurrencyAction, saveCurrencyDefinitionAction, type FormState } from "@/app/actions";
import { SubmitButton } from "./submit-button";
import type { ContractType } from "@/lib/contract-types";
import type { CurrencyDefinition } from "@/lib/contract-currencies";

function EditIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M11.5 4.5 15.5 8.5M3.5 16.5l3.7-.8L16 6.9a2.1 2.1 0 0 0-3-3L4.2 12.7l-.7 3.8Z" /></svg>;
}
function TrashIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h12M8 6V4h4v2m2 0-.6 10H6.6L6 6m2.5 3v4m3-4v4" /></svg>;
}

function CurrencySetting({ type, currency, currencies }: { type: ContractType; currency: string; currencies: CurrencyDefinition[] }) {
  const [state, action] = useFormState<FormState, FormData>(saveContractCurrencyAction, {});
  return (
    <form action={action} className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between">
      <input type="hidden" name="tipo" value={type.id} />
      <div>
        <h3 className="text-sm font-semibold text-ink dark:text-white">{type.label}</h3>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">
          {type.templateBased ? "Los contratos nuevos usarán esta divisa en el formulario y en el documento." : "Los registros nuevos usarán esta divisa."}
        </p>
        {state.error && <p role="alert" className="mt-2 text-xs text-red-700">{state.error}</p>}
        {state.ok && <p role="status" className="mt-2 text-xs text-emerald-700">{state.ok}</p>}
      </div>
      <div className="flex items-end gap-3">
        <div className="min-w-40">
          <label className="label" htmlFor={`currency-${type.id}`}>Divisa</label>
          <select id={`currency-${type.id}`} name="moneda" defaultValue={currency} className="input">
            {currencies.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.name}</option>)}
          </select>
        </div>
        <SubmitButton>Guardar</SubmitButton>
      </div>
    </form>
  );
}

function CurrencyEditor({ currency, isNew = false, onClose }: { currency?: CurrencyDefinition; isNew?: boolean; onClose: () => void }) {
  const [state, action] = useFormState<FormState, FormData>(saveCurrencyDefinitionAction, {});
  useEffect(() => { if (state.ok) onClose(); }, [onClose, state.ok]);
  const isBase = currency?.code === "BOB";
  return (
    <form action={action} className="rounded-xl border border-stone-200 bg-white p-4 dark:border-carbon-700 dark:bg-carbon-950">
      <input type="hidden" name="isNew" value={String(isNew)} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div>
          <label className="label">Código ISO</label>
          <input className="input uppercase" name="code" defaultValue={currency?.code ?? ""} placeholder="PYG" maxLength={3} readOnly={!isNew} required />
        </div>
        <div className="xl:col-span-2">
          <label className="label">Nombre plural</label>
          <input className="input" name="name" defaultValue={currency?.name ?? ""} placeholder="Guaraníes Paraguayos" maxLength={60} required />
        </div>
        <div className="xl:col-span-2">
          <label className="label">Nombre singular</label>
          <input className="input" name="singularName" defaultValue={currency?.singularName ?? ""} placeholder="Guaraní Paraguayo" maxLength={60} required />
        </div>
        <div>
          <label className="label">Símbolo</label>
          <input className="input" name="symbol" defaultValue={currency?.symbol ?? ""} placeholder="₲" maxLength={8} required />
        </div>
        <div className="sm:col-span-2 xl:col-span-2">
          <label className="label">Equivalencia: Bs. por 1 {currency?.code ?? "unidad"}</label>
          {isBase ? <><input className="input" value="1" readOnly /><input type="hidden" name="bobPerUnit" value="1" /></> : <input className="input" name="bobPerUnit" type="number" min="0.000001" max="1000000" step="any" inputMode="decimal" defaultValue={currency?.bobPerUnit ?? ""} placeholder="Ingresa el tipo de cambio" />}
        </div>
        <label className="flex items-center gap-2 self-end pb-3 text-sm text-ink-soft dark:text-carbon-300">
          <input type="checkbox" name="enabled" value="true" defaultChecked={currency?.enabled ?? true} disabled={isBase} />
          {isBase && <input type="hidden" name="enabled" value="true" />}
          Disponible en contratos nuevos
        </label>
        <div className="flex items-end"><SubmitButton>{isNew ? "Agregar divisa" : "Guardar cambios"}</SubmitButton></div>
      </div>
      {state.error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{state.error}</p>}
      {state.ok && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}
    </form>
  );
}

export function ContractCurrencySettings({ types, currencies, values, advisorsCanChangeCurrency }: {
  types: ContractType[];
  currencies: CurrencyDefinition[];
  values: Record<string, string>;
  advisorsCanChangeCurrency: boolean;
}) {
  const [currencyEditor, setCurrencyEditor] = useState<{ mode: "new" } | { mode: "edit"; currency: CurrencyDefinition } | null>(null);
  const [currencyToDelete, setCurrencyToDelete] = useState<CurrencyDefinition | null>(null);
  const enabled = currencies.filter((currency) => currency.enabled && currency.bobPerUnit !== null);
  return <div className="space-y-5">
    <AdvisorCurrencyPermission allowed={advisorsCanChangeCurrency} />
    <section className="space-y-3">
      <div>
        <h3 className="text-base font-semibold text-ink dark:text-white">Divisas por tipo de contrato</h3>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Cada tipo usará la divisa elegida al crear contratos nuevos.</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">{types.map((type) => <CurrencySetting key={type.id} type={type} currency={values[type.id] ?? "BOB"} currencies={enabled} />)}</div>
    </section>
    <section className="panel space-y-4 p-5">
      <div>
        <h3 className="text-base font-semibold text-ink dark:text-white">Catálogo de divisas y tipos de cambio</h3>
        <p className="mt-1 max-w-4xl text-sm leading-6 text-ink-mute dark:text-carbon-400">Administra códigos, nombres, símbolos y equivalencias manuales frente al boliviano. Una divisa solo estará disponible al activarla y definir cuántos Bs. equivale una unidad. BOB es la divisa base del dashboard. Desactivar una divisa no altera contratos existentes.</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-carbon-700">
        <table className="w-full min-w-[760px] divide-y divide-stone-200 text-left text-sm dark:divide-carbon-800">
          <thead className="bg-stone-50 text-xs uppercase tracking-wide text-ink-mute dark:bg-carbon-900 dark:text-carbon-400">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Código</th>
              <th scope="col" className="px-4 py-3 font-semibold">Divisa</th>
              <th scope="col" className="px-4 py-3 font-semibold">Símbolo</th>
              <th scope="col" className="px-4 py-3 font-semibold">Equivalencia</th>
              <th scope="col" className="px-4 py-3 font-semibold">Estado</th>
              <th scope="col" className="px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 bg-white dark:divide-carbon-800 dark:bg-carbon-950">
            {currencies.map((currency) => <tr key={currency.code}>
              <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink dark:text-white">{currency.code}</td>
              <td className="px-4 py-3 text-ink-soft dark:text-carbon-300">{currency.name} <span className="text-ink-mute dark:text-carbon-500">({currency.singularName})</span></td>
              <td className="whitespace-nowrap px-4 py-3 text-ink-soft dark:text-carbon-300">{currency.symbol}</td>
              <td className="whitespace-nowrap px-4 py-3 text-ink-soft dark:text-carbon-300">{currency.bobPerUnit === null ? "Pendiente" : `1 ${currency.code} = ${currency.bobPerUnit.toLocaleString("es-BO")} Bs.`}</td>
              <td className="whitespace-nowrap px-4 py-3">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${currency.enabled ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-stone-100 text-ink-mute dark:bg-carbon-800 dark:text-carbon-400"}`}>
                  {currency.enabled ? "Disponible" : "Desactivada"}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <div className="flex items-center gap-2">
                  <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-mute transition hover:bg-stone-100 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" onClick={() => setCurrencyEditor({ mode: "edit", currency })} aria-label={`Editar divisa ${currency.code}`} title={`Editar ${currency.code}`}><EditIcon /></button>
                  {currency.code === "BOB"
                    ? <span className="text-xs text-ink-mute dark:text-carbon-500">Base protegida</span>
                    : <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-700 transition hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 dark:text-red-300 dark:hover:bg-red-500/10" onClick={() => setCurrencyToDelete(currency)} aria-label={`Eliminar divisa ${currency.code}`} title={`Eliminar ${currency.code}`}><TrashIcon /></button>}
                </div>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="border-t border-stone-200 pt-4">
        <button type="button" className="btn-ghost" onClick={() => setCurrencyEditor({ mode: "new" })}>Agregar divisa</button>
      </div>
    </section>
    {currencyEditor && <ModalViewport className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCurrencyEditor(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="currency-editor-title" className="my-auto w-full max-w-4xl rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl dark:border-carbon-700 dark:bg-carbon-950">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h3 id="currency-editor-title" className="text-lg font-semibold text-ink dark:text-white">{currencyEditor.mode === "new" ? "Agregar divisa" : `Editar ${currencyEditor.currency.code}`}</h3>
            <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{currencyEditor.mode === "new" ? "Completa los datos de la nueva divisa." : "Actualiza los datos de esta divisa."}</p>
          </div>
          <button type="button" className="btn-ghost" onClick={() => setCurrencyEditor(null)} aria-label="Cerrar ventana">Cerrar</button>
        </div>
        <CurrencyEditor key={currencyEditor.mode === "new" ? "new" : currencyEditor.currency.code} currency={currencyEditor.mode === "edit" ? currencyEditor.currency : undefined} isNew={currencyEditor.mode === "new"} onClose={() => setCurrencyEditor(null)} />
      </section>
    </ModalViewport>}
    {currencyToDelete && <DeleteCurrencyConfirmation currency={currencyToDelete} onClose={() => setCurrencyToDelete(null)} />}
  </div>;
}

function DeleteCurrencyConfirmation({ currency, onClose }: { currency: CurrencyDefinition; onClose: () => void }) {
  const [state, action] = useFormState<FormState, FormData>(deleteCurrencyDefinitionAction, {});
  useEffect(() => {
    if (state.ok) onClose();
  }, [onClose, state.ok]);

  return <ModalViewport className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
    <section role="dialog" aria-modal="true" aria-labelledby="delete-currency-title" className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl dark:border-carbon-700 dark:bg-carbon-950">
      <h3 id="delete-currency-title" className="text-lg font-semibold text-ink dark:text-white">¿Eliminar {currency.code} · {currency.name}?</h3>
      <p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">La divisa dejará de aparecer en el catálogo y en nuevos contratos de esta oficina. No se podrá eliminar si está asignada o figura en contratos existentes.</p>
      {state.error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{state.error}</p>}
      <form action={action} className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <input type="hidden" name="code" value={currency.code} />
        <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
        <SubmitButton>Confirmar eliminación</SubmitButton>
      </form>
    </section>
  </ModalViewport>;
}

function AdvisorCurrencyPermission({ allowed }: { allowed: boolean }) {
  const [enabled, setEnabled] = useState(allowed);
  const [pendingAllowed, setPendingAllowed] = useState<boolean | null>(null);

  useEffect(() => setEnabled(allowed), [allowed]);

  return <>
    <section className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-sm font-semibold text-ink dark:text-white">Cambio de divisa por asesores</h3>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{enabled ? "Los asesores podrán elegir cualquier divisa activa al crear un contrato." : "Los asesores usarán la divisa asignada por administración a cada tipo de contrato."}</p>
      </div>
      <label className="inline-flex cursor-pointer items-center gap-3 self-start sm:self-center">
        <span className="text-sm font-medium text-ink-soft dark:text-carbon-300">{enabled ? "Permitido" : "Bloqueado"}</span>
        <input className="peer sr-only" type="checkbox" checked={enabled} onChange={() => setPendingAllowed(!enabled)} role="switch" aria-label="Permitir que los asesores cambien la divisa" />
        <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-stone-300 transition peer-checked:bg-gold-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-600 dark:bg-carbon-700 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
      </label>
    </section>
    {pendingAllowed !== null && <AdvisorCurrencyPermissionConfirmation
      key={String(pendingAllowed)}
      allowed={pendingAllowed}
      onCancel={() => setPendingAllowed(null)}
      onSaved={() => { setEnabled(pendingAllowed); setPendingAllowed(null); }}
    />}
  </>;
}

function AdvisorCurrencyPermissionConfirmation({ allowed, onCancel, onSaved }: { allowed: boolean; onCancel: () => void; onSaved: () => void }) {
  const [state, action] = useFormState<FormState, FormData>(saveAdvisorCurrencyChangeAllowedAction, {});
  useEffect(() => { if (state.ok) onSaved(); }, [onSaved, state.ok]);

  return <ModalViewport className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
    <section role="dialog" aria-modal="true" aria-labelledby="advisor-currency-confirm-title" className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl dark:border-carbon-700 dark:bg-carbon-950">
      <h3 id="advisor-currency-confirm-title" className="text-lg font-semibold text-ink dark:text-white">
        {allowed ? "¿Permitir cambio de divisa a los asesores?" : "¿Deshabilitar el cambio de divisa para los asesores?"}
      </h3>
      <p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">
        {allowed
          ? "Los asesores podrán elegir cualquier divisa activa al crear contratos."
          : "Los asesores usarán la divisa asignada por administración a cada tipo de contrato."}
      </p>
      {state.error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{state.error}</p>}
      <form action={action} className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <input type="hidden" name="allowed" value={String(allowed)} />
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <SubmitButton>{allowed ? "Confirmar activación" : "Confirmar desactivación"}</SubmitButton>
      </form>
    </section>
  </ModalViewport>;
}
