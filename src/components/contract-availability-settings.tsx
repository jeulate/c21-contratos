"use client";

import { useFormState } from "react-dom";
import { useState } from "react";
import { saveEnabledContractTypesAction, type FormState } from "@/app/actions";
import type { ContractType } from "@/lib/contract-types";
import { SubmitButton } from "./submit-button";

export function ContractAvailabilitySettings({ types, enabledIds }: { types: ContractType[]; enabledIds: string[] }) {
  const [state, action] = useFormState<FormState, FormData>(saveEnabledContractTypesAction, {});
  const [selectedIds, setSelectedIds] = useState(enabledIds);
  const enabled = new Set(selectedIds);

  return <form action={action} className="panel space-y-5 p-5 sm:p-6">
    <header>
      <h2 className="text-sm font-semibold text-ink dark:text-white">Tipos de contrato disponibles</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-mute dark:text-carbon-400">
        Elige qué modelos podrán seleccionar los asesores al crear contratos en esta oficina. Los cuatro modelos de exclusividad están habilitados inicialmente. Deshabilitar un tipo solo lo oculta para nuevas creaciones; no afecta los contratos existentes.
      </p>
    </header>
    <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 dark:divide-carbon-800 dark:border-carbon-700">
      {types.map((type) => <label key={type.id} className="flex cursor-pointer items-start gap-3 p-4 transition hover:bg-stone-50 dark:hover:bg-carbon-900">
        <input type="checkbox" name="enabledContractTypes" value={type.id} checked={enabled.has(type.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, type.id] : current.filter((id) => id !== type.id))} className="mt-1 h-4 w-4 accent-gold-600" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink dark:text-white">{type.label}</span>
          <span className="mt-1 block text-xs text-ink-mute dark:text-carbon-400">{type.templateBased ? "Modelo con plantilla legal" : "Formulario estándar"}</span>
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${enabled.has(type.id) ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-stone-100 text-ink-mute dark:bg-carbon-800 dark:text-carbon-400"}`}>
          {enabled.has(type.id) ? "Habilitado" : "Deshabilitado"}
        </span>
      </label>)}
    </div>
    <p className="text-xs text-ink-mute dark:text-carbon-400">Los modelos con plantilla requieren además una plantilla legal activa para poder crear contratos.</p>
    {state.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{state.error}</p>}
    {state.ok && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{state.ok}</p>}
    <SubmitButton>Guardar disponibilidad</SubmitButton>
  </form>;
}
