"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import { saveClosureOfficeSettingsAction, type FormState } from "@/app/actions";
import { CorporateSelect } from "@/components/corporate-select";
import type { ClosureCategory, ClosureGroup, ClosureOfficeSettings } from "@/lib/closure-settings";

type Advisor = { username: string; name: string; categoryId?: string; teamId?: string; triple21GroupId?: string; active?: boolean };
const blankCategory = (): ClosureCategory => ({ id: crypto.randomUUID(), name: "", advisorPercent: 0, teamOfficePercent: 0, teamLeaderPercent: 0, active: true });
const blankGroup = (type: ClosureGroup["type"]): ClosureGroup => ({ id: crypto.randomUUID(), name: "", type, active: true });

export function ClosureSettingsForm({ initial, advisors }: { initial: ClosureOfficeSettings; advisors: Advisor[] }) {
  const [settings, setSettings] = useState(initial);
  const leaderOptions = [
    { value: "", label: "Sin asignar" },
    ...advisors.filter((advisor) => advisor.active).map((advisor) => ({ value: advisor.username, label: advisor.name })),
  ];
  const [editingCategory, setEditingCategory] = useState<ClosureCategory | null>(null);
  const [pendingGroup, setPendingGroup] = useState<ClosureGroup | null>(null);
  const groupStatusDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = groupStatusDialog.current;
    if (pendingGroup && dialog && !dialog.open) dialog.showModal();
  }, [pendingGroup]);

  const [state, action] = useFormState<FormState, FormData>(saveClosureOfficeSettingsAction, {});
  const updateCategory = (id: string, patch: Partial<ClosureCategory>) => setSettings((current) => ({ ...current, categories: current.categories.map((item) => item.id === id ? { ...item, ...patch } : item) }));
  const updateGroup = (id: string, patch: Partial<ClosureGroup>) => setSettings((current) => ({ ...current, groups: current.groups.map((item) => item.id === id ? { ...item, ...patch } : item) }));
  const saveCategoryDraft = () => {
    if (!editingCategory) return;
    const name = editingCategory.name.trim();
    if (name.length < 2 || !Number.isFinite(editingCategory.advisorPercent) || editingCategory.advisorPercent < 0 || editingCategory.advisorPercent > 100) return;
    if (settings.categories.some((item) => item.id !== editingCategory.id && item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) return;
    setSettings((current) => ({ ...current, categories: current.categories.some((item) => item.id === editingCategory.id)
      ? current.categories.map((item) => item.id === editingCategory.id ? { ...editingCategory, name } : item)
      : [...current.categories, { ...editingCategory, name }] }));
    setEditingCategory(null);
  };
  const categoryNameTaken = Boolean(editingCategory && settings.categories.some((item) => item.id !== editingCategory.id && item.name.trim().toLocaleLowerCase() === editingCategory.name.trim().toLocaleLowerCase()));
  const categoryDraftValid = Boolean(editingCategory && editingCategory.name.trim().length >= 2 && Number.isFinite(editingCategory.advisorPercent) && editingCategory.advisorPercent >= 0 && editingCategory.advisorPercent <= 100 && !categoryNameTaken);
  const removeCategory = (category: ClosureCategory) => {
    if (advisors.some((advisor) => advisor.categoryId === category.id)) return;
    if (!window.confirm(`¿Quitar la categoría ${category.name}? El cambio se aplicará al guardar la configuración.`)) return;
    setSettings((current) => ({ ...current, categories: current.categories.filter((item) => item.id !== category.id) }));
  };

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
        <button type="button" disabled={Boolean(editingCategory)} className="btn" onClick={() => setEditingCategory(blankCategory())}>Agregar categoría</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead><tr className="border-b border-stone-200 text-xs uppercase tracking-wide text-ink-mute dark:border-carbon-800 dark:text-carbon-400"><th className="px-5 py-3 font-medium">Categoría</th><th className="px-4 py-3 font-medium">Asesor (%)</th><th className="px-4 py-3 font-medium">Estado</th><th className="px-5 py-3 text-right font-medium">Acciones</th></tr></thead>
          <tbody>{settings.categories.map((category) => {
            const assigned = advisors.some((advisor) => advisor.categoryId === category.id);
            return <tr key={category.id} className="border-b border-stone-100 last:border-0 dark:border-carbon-800">
              <td className="px-5 py-4 font-medium">{category.name}</td>
              <td className="px-4 py-4 tabular-nums">{category.advisorPercent.toLocaleString("es-BO", { maximumFractionDigits: 2 })}%</td>
              <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${category.active ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-stone-100 text-stone-600 dark:bg-carbon-800 dark:text-carbon-300"}`}>{category.active ? "Activa" : "Inactiva"}</span></td>
              <td className="px-5 py-4"><div className="flex justify-end gap-2">
                <button type="button" disabled={Boolean(editingCategory)} className="rounded-lg border border-gold-700 px-3 py-1.5 text-sm font-medium text-gold-800 transition hover:bg-gold-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gold-400 dark:text-gold-300 dark:hover:bg-carbon-800" onClick={() => setEditingCategory({ ...category })}>Editar</button>
                <button type="button" className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-ink-soft transition hover:bg-stone-50 dark:border-carbon-700 dark:text-carbon-200 dark:hover:bg-carbon-800" onClick={() => updateCategory(category.id, { active: !category.active })}>{category.active ? "Desactivar" : "Activar"}</button>
                <button type="button" disabled={assigned} title={assigned ? "Reasigna primero a los asesores de esta categoría." : "Quitar categoría"} className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40" onClick={() => removeCategory(category)}>Quitar</button>
              </div></td>
            </tr>;
          })}</tbody>
        </table>
        {!settings.categories.length && <p className="p-6 text-center text-sm text-ink-mute dark:text-carbon-400">Agrega al menos una categoría para continuar.</p>}
      </div>
      {editingCategory && <div className="border-t border-stone-200 bg-stone-50 p-5 dark:border-carbon-800 dark:bg-carbon-950/40">
        <div className="grid gap-3 sm:grid-cols-[minmax(180px,1fr)_minmax(160px,0.6fr)_auto] sm:items-end">
          <label><span className="label">Nombre de categoría</span><input autoFocus className="input" maxLength={80} value={editingCategory.name} onChange={(event) => setEditingCategory({ ...editingCategory, name: event.target.value })} placeholder="Ej.: Bronze II" /></label>
          <label><span className="label">Porcentaje del asesor (%)</span><input className="input" type="number" min="0" max="100" step="0.01" value={editingCategory.advisorPercent} onChange={(event) => setEditingCategory({ ...editingCategory, advisorPercent: Number(event.target.value) })} /></label>
          <div className="flex gap-2"><button type="button" disabled={!categoryDraftValid} className="btn" onClick={saveCategoryDraft}>Guardar categoría</button><button type="button" className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-semibold transition hover:bg-white dark:border-carbon-700 dark:hover:bg-carbon-800" onClick={() => setEditingCategory(null)}>Cancelar</button></div>
        </div>
        {!categoryDraftValid && <p className="mt-2 text-sm text-red-600 dark:text-red-300">{categoryNameTaken ? "Ya existe una categoría con ese nombre." : "Ingresa un nombre de al menos 2 caracteres y un porcentaje entre 0 y 100."}</p>}
      </div>}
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

    <section className="panel relative overflow-visible">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-5 dark:border-carbon-800">
        <div><h3 className="font-semibold">Equipos y Triple 21</h3><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Asigna aquí los integrantes y el Team Leader. Los asesores sin Team conservan el cálculo individual. Triple 21 se usa para clasificación y reportes.</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="btn" disabled={settings.groups.filter((item) => item.type === "TEAM").length >= 4} onClick={() => setSettings((current) => ({ ...current, groups: [...current.groups, blankGroup("TEAM")] }))}>Agregar Team</button><button type="button" className="rounded-lg border border-gold-700 px-4 py-2.5 text-sm font-semibold text-gold-800 transition hover:bg-gold-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gold-400 dark:text-gold-300 dark:hover:bg-carbon-800" disabled={settings.groups.filter((item) => item.type === "TRIPLE_21").length >= 5} onClick={() => setSettings((current) => ({ ...current, groups: [...current.groups, blankGroup("TRIPLE_21")] }))}>Agregar Triple 21</button></div>
      </div>
      <div className="space-y-3 p-5">{settings.groups.map((group) => <div key={group.id} className="grid gap-3 rounded-xl border border-stone-200 p-4 dark:border-carbon-700 sm:grid-cols-[minmax(150px,1fr)_minmax(180px,1fr)_auto_auto]">
        <label><span className="label">{group.type === "TEAM" ? "Nombre del Team" : "Nombre de Triple 21"}</span><input className="input" required maxLength={80} value={group.name} onChange={(event) => updateGroup(group.id, { name: event.target.value })} placeholder={group.type === "TEAM" ? "Ej.: Fénix" : "Ej.: Equipo Atlas"} /></label>
        <div>
          <span className="label">{group.type === "TEAM" ? "Team Leader" : "Capitán de Triple 21"}</span>
          <CorporateSelect
            id={`closure-group-leader-${group.id}`}
            value={group.leaderUsername ?? ""}
            options={leaderOptions}
            placeholder="Selecciona asesor"
            searchable
            searchPlaceholder="Buscar asesor…"
            onValueChange={(value) => updateGroup(group.id, { leaderUsername: value || undefined })}
          />
        </div>
        <label className="flex w-fit cursor-pointer items-center gap-2 self-end pb-2 text-sm text-ink-soft dark:text-carbon-300">
          <span>{group.active ? "Activo" : "Inactivo"}</span>
          <input className="peer sr-only" type="checkbox" role="switch" checked={group.active} aria-label={`Estado de ${group.name.trim() || (group.type === "TEAM" ? "Team" : "Triple 21")}`} onChange={() => setPendingGroup(group)} />
          <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-stone-300 transition peer-checked:bg-gold-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-600 dark:bg-carbon-700 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
        </label>
        <button type="button" disabled={advisors.some((advisor) => advisor.teamId === group.id || advisor.triple21GroupId === group.id)} title={advisors.some((advisor) => advisor.teamId === group.id || advisor.triple21GroupId === group.id) ? "Reasigna primero a los asesores de esta agrupación." : "Quitar agrupación"} className="self-end rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40" onClick={() => setSettings((current) => ({ ...current, groups: current.groups.filter((item) => item.id !== group.id) }))}>Quitar</button>
      </div>)}{!settings.groups.length && <p className="text-sm text-ink-mute dark:text-carbon-400">Puedes dejar los equipos vacíos y configurarlos más adelante.</p>}</div>
    </section>
    <section className="panel p-5 sm:p-6">
      <h3 className="font-semibold">Cuenta para depósitos de comisión</h3>
      <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Estos datos se muestran al asesor antes de adjuntar el comprobante. Para cierres Team se usan para el pago a la oficina; el pago al Team Leader se coordina directamente con él.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {([ ["bank", "Banco", "Ej.: BNB"], ["account", "Número de cuenta", "Número de cuenta bancaria"], ["holder", "Titular", "Nombre del titular"], ["taxId", "NIT/CI", "Documento del titular"] ] as const).map(([key, label, placeholder]) => <label key={key}><span className="label">{label}</span><input className="input" maxLength={120} value={settings.commissionAccount?.[key] ?? ""} onChange={(event) => setSettings((current) => ({ ...current, commissionAccount: { bank: current.commissionAccount?.bank ?? "", account: current.commissionAccount?.account ?? "", holder: current.commissionAccount?.holder ?? "", taxId: current.commissionAccount?.taxId ?? "", [key]: event.target.value } }))} placeholder={placeholder} /></label>)}
      </div>
    </section>
    <div className="flex flex-wrap items-center gap-3"><button type="submit" className="btn">Guardar configuración</button>{state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}{state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{state.error}</p>}</div>
    {pendingGroup && (
      <dialog
        ref={groupStatusDialog}
        onClose={() => setPendingGroup(null)}
        aria-labelledby="closure-group-status-title"
        aria-describedby="closure-group-status-description"
        className="modal-native fixed left-1/2 top-1/2 m-0 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 text-ink shadow-2xl backdrop:bg-black/60 dark:border-carbon-700 dark:bg-carbon-950 dark:text-white"
      >
        <h3 id="closure-group-status-title" className="text-lg font-semibold">
          {pendingGroup.active ? "¿Desactivar" : "¿Activar"} {pendingGroup.name.trim() || (pendingGroup.type === "TEAM" ? "Team" : "Triple 21")}?
        </h3>
        <p id="closure-group-status-description" className="mt-2 text-sm text-ink-mute dark:text-carbon-400">
          El cambio se aplicará al presionar Guardar configuración.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className="btn-ghost" onClick={() => groupStatusDialog.current?.close()}>Cancelar</button>
          <button type="button" className="btn" onClick={() => {
            updateGroup(pendingGroup.id, { active: !pendingGroup.active });
            groupStatusDialog.current?.close();
          }}>
            {pendingGroup.active ? "Desactivar" : "Activar"}
          </button>
        </div>
      </dialog>
    )}
  </form>;
}
