"use client";

import { useFormState } from "react-dom";
import { saveContractCommissionSettingsAction, type FormState } from "@/app/actions";
import type { ContractCommissionSettings } from "@/lib/contract-commission-settings";
import { SubmitButton } from "./submit-button";

const fields = [
  { id: "exclusiva-venta", label: "Exclusiva de venta", description: "Porcentaje sobre el precio de venta." },
  { id: "exclusiva-alquiler", label: "Exclusiva de alquiler", description: "Porcentaje de un canon mensual. 100% equivale a un canon." },
  { id: "exclusiva-anticretico", label: "Exclusiva de anticrético", description: "Porcentaje sobre el monto de anticrético." },
  { id: "exclusiva-rural", label: "Exclusiva rural", description: "Porcentaje sobre el precio total rural." },
] as const;

export function ContractCommissionSettingsForm({ settings }: { settings: ContractCommissionSettings }) {
  const [state, action] = useFormState<FormState, FormData>(saveContractCommissionSettingsAction, {});

  return <section className="panel space-y-4 p-5">
    <div>
      <h3 className="text-base font-semibold text-ink dark:text-white">Comisiones por tipo de contrato</h3>
      <p className="mt-1 max-w-4xl text-sm leading-6 text-ink-mute dark:text-carbon-400">
        Define el porcentaje que se guardará en los nuevos contratos. En alquiler, el 100% representa una comisión equivalente a un canon mensual. Los contratos existentes conservan el valor con el que fueron registrados.
      </p>
    </div>
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {fields.map((field) => <div key={field.id} className="rounded-xl border border-stone-200 p-4 dark:border-carbon-700">
          <label className="label" htmlFor={`commission-${field.id}`}>{field.label} · comisión (%)</label>
          <p className="mb-2 text-xs leading-5 text-ink-mute dark:text-carbon-400">{field.description}</p>
          <div className="relative">
            <input id={`commission-${field.id}`} name={field.id} type="number" min="0" max="100" step="0.01" inputMode="decimal" defaultValue={settings[field.id]} className="input pr-10" required />
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-mute dark:text-carbon-400">%</span>
          </div>
        </div>)}
      </div>
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}
      <SubmitButton>Guardar comisiones</SubmitButton>
    </form>
  </section>;
}
