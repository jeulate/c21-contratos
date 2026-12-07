"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import { saveClosureOfficeSettingsAction, type FormState } from "@/app/actions";
import { CorporateSelect } from "@/components/corporate-select";
import type { ClosureCategory, ClosureGroup, ClosureOfficeSettings } from "@/lib/closure-settings";

type Advisor = { username: string; name: string };
const blankCategory = (): ClosureCategory => ({ id: crypto.randomUUID(), name: "", advisorPercent: 0, teamOfficePercent: 0, teamLeaderPercent: 0, active: true });
const blankGroup = (type: ClosureGroup["type"]): ClosureGroup => ({ id: crypto.randomUUID(), name: "", type, active: true });

export function ClosureSettingsForm({ initial, advisors }: { initial: ClosureOfficeSettings; advisors: Advisor[] }) {
  const [settings, setSettings] = useState(initial);
  const [state, action] = useFormState<FormState, FormData>(saveClosureOfficeSettingsAction, {});
  const updateCategory = (id: string, patch: Partial<ClosureCategory>) => setSettings((current) => ({ ...current, categories: current.categories.map((item) => item.id === id ? { ...item, ...patch } : item) }));
  const updateGroup = (id: string, patch: Partial<ClosureGroup>) => setSettings((current) => ({ ...current, groups: current.groups.map((item) => item.id === id ? { ...item, ...patch } : item) }));

  return <form action={action} className="space-y-5">
    <input type="hidden" name="settings" value={JSON.stringify(settings)} />
    <section className="panel p-5 sm:p-6">
      <h3 className="font-semibold">Reparto individual de comisión</h3>
      <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Se aplica a asesores sin Team y a los Team Leaders. La oficina nacional recibe primero su porcentaje; el saldo se divide según la categoría.</p>
      <label className="mt-4 block max-w-xs"><span className="label">Porcentaje de oficina nacional (%)</span><input className="input" type="number" min="0" max="100" step="0.01" value={settings.nationalOfficePercent ?? ""} placeholder="Ej.: 8" onChange={(event) => setSettings((current) => ({ ...current, nationalOfficePercent: event.target.value === "" ? null : Number(event.target.value) }))} /></label>
    </section>

    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-5 dark:border-carbon-800">
        <div><h3 className="font-semibold">Categorías · cálculo individual</h3><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">El porcentaje del asesor se calcula sobre el saldo posterior al porcentaje nacional.</p></div>
        <button type="button" className="btn-secondary" onClick={() => setSettings((current) => ({ ...current, categories: [...current.categories, blankCategory()] }))}>Agregar categoría</button>
      </div>
      <div className="space-y-3 p-5">
        {settings.categories.map((category) => <div key={category.id} className="grid gap-3 rounded-xl border border-stone-200 p-4 dark:border-carbon-700 sm:grid-cols-[minmax(150px,1fr)_minmax(150px,0.65fr)_auto]">
          <label><span className="label">Nombre de categoría</span><input className="input" required maxLength={80} value={category.name} onChange={(event) => updateCategory(category.id, { name: event.target.value })} placeholder="Ej.: Gold" /></label>
          <label><span className="label">Porcentaje del asesor (%)</span><input className="input" type="number" min="0" max="100" step="0.01" value={category.advisorPercent} onChange={(event) => updateCategory(category.id, { advisorPercent: Number(event.target.value) })} /></label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={category.active} onChange={(event) => updateCategory(category.id, { active: event.target.checked })} /> Activa</label>
        </div>)}
        {!settings.categories.length && <p className="rounded-xl bg-stone-50 p-6 text-center text-sm text-ink-mute dark:bg-carbon-800">Agrega al menos una categoría para continuar.</p>}
      </div>
    </section>

    <section className="panel overflow-hidden">
      <div className="border-b border-stone-200 p-5 dark:border-carbon-800"><h3 className="font-semibold">Reparto para integrantes de Team</h3><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Solo se aplica a integrantes que no sean Team Leader. Los porcentajes se calculan sobre la base de comisión; el remanente corresponde al asesor.</p></div>
      <div className="space-y-3 p-5">
        {settings.categories.map((category) => {
          const total = category.teamOfficePercent + category.teamLeaderPercent;
          const exceeds = total > 100;
          return <div key={category.id} className="grid gap-3 rounded-xl border border-stone-200 p-4 dark:border-carbon-700 sm:grid-cols-[minmax(130px,0.7fr)_repeat(2,minmax(150px,1fr))_minmax(120px,0.6fr)] sm:items-end">
            <div><p className="label">Categoría</p><p className="font-medium">{category.name || "Nueva categoría"}</p></div>
            <label><span className="label">Oficina Team (%)</span><input className="input" type="number" min="0" max="100" step="0.01" value={category.teamOfficePercent} onChange={(event) => updateCategory(category.id, { teamOfficePercent: Number(event.target.value) })} /></label>
            <label><span className="label">Team Leader (%)</span><input className="input" type="number" min="0" max="100" step="0.01" value={category.teamLeaderPercent} onChange={(event) => updateCategory(category.id, { teamLeaderPercent: Number(event.target.value) })} /></label>
            <div className="pb-2"><p className="label">Total asignado</p><p className={`text-sm font-semibold ${exceeds ? "text-red-600 dark:text-red-300" : ""}`}>{total.toLocaleString("es-BO", { maximumFractionDigits: 2 })}%{exceeds ? " · supera 100%" : ""}</p></div>
          </div>;
        })}
        {!settings.categories.length && <p className="text-sm text-ink-mute dark:text-carbon-400">Agrega categorías para configurar los porcentajes de Team.</p>}
      </div>
    </section>

    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-5 dark:border-carbon-800">
        <div><h3 className="font-semibold">Equipos y Triple 21</h3><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Asigna aquí los integrantes y el Team Leader. Los asesores sin Team conservan el cálculo individual. Triple 21 se usa para clasificación y reportes.</p></div>
        <div className="flex gap-2"><button type="button" className="btn-secondary" disabled={settings.groups.filter((item) => item.type === "TEAM").length >= 4} onClick={() => setSettings((current) => ({ ...current, groups: [...current.groups, blankGroup("TEAM")] }))}>Agregar Team</button><button type="button" className="btn-secondary" disabled={settings.groups.filter((item) => item.type === "TRIPLE_21").length >= 5} onClick={() => setSettings((current) => ({ ...current, groups: [...current.groups, blankGroup("TRIPLE_21")] }))}>Agregar Triple 21</button></div>
      </div>
      <div className="space-y-3 p-5">{settings.groups.map((group) => <div key={group.id} className="grid gap-3 rounded-xl border border-stone-200 p-4 dark:border-carbon-700 sm:grid-cols-[minmax(150px,1fr)_minmax(180px,1fr)_auto_auto]">
        <label><span className="label">{group.type === "TEAM" ? "Nombre del Team" : "Nombre de Triple 21"}</span><input className="input" required maxLength={80} value={group.name} onChange={(event) => updateGroup(group.id, { name: event.target.value })} placeholder={group.type === "TEAM" ? "Ej.: Fénix" : "Ej.: Equipo Atlas"} /></label>
        <div>{group.type === "TEAM" && <><span className="label">Team Leader</span><CorporateSelect id={`closure-team-leader-${group.id}`} value={group.leaderUsername ?? ""} options={advisors.map((advisor) => ({ value: advisor.username, label: advisor.name }))} placeholder="Selecciona asesor" searchable searchPlaceholder="Buscar asesor…" onValueChange={(value) => updateGroup(group.id, { leaderUsername: value })} /></>}</div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={group.active} onChange={(event) => updateGroup(group.id, { active: event.target.checked })} /> Activo</label>
        <button type="button" className="btn-ghost self-end" onClick={() => setSettings((current) => ({ ...current, groups: current.groups.filter((item) => item.id !== group.id) }))}>Quitar</button>
      </div>)}{!settings.groups.length && <p className="text-sm text-ink-mute dark:text-carbon-400">Puedes dejar los equipos vacíos y configurarlos más adelante.</p>}</div>
    </section>
    <div className="flex flex-wrap items-center gap-3"><button type="submit" className="btn-primary">Guardar configuración</button>{state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}{state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{state.error}</p>}</div>
  </form>;
}
