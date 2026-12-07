"use client";

import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { assignClosureAdvisorAction, type FormState } from "@/app/actions";
import { CorporateSelect } from "@/components/corporate-select";
import type { ClosureCategory, ClosureGroup } from "@/lib/closure-settings";

type Advisor = { username: string; name: string; active: boolean; categoryId?: string; teamId?: string; triple21GroupId?: string };
const PAGE_SIZE = 10;

function SaveAssignmentButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="btn inline-flex min-w-[112px] items-center gap-2 px-3 py-2" aria-label={pending ? "Guardando asignación" : "Guardar asignación"}>
    {pending ? <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4Z"/></svg> : <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 3.5h10l2.5 2.5v10.5H3.5V3.5H4Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/><path d="M6 3.5v4h7v-4M6 16v-5h8v5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg>}
    {pending ? "Guardando…" : "Guardar"}
  </button>;
}

function AssignmentRow({ advisor, categories, groups }: { advisor: Advisor; categories: ClosureCategory[]; groups: ClosureGroup[] }) {
  const [state, action] = useFormState<FormState, FormData>(assignClosureAdvisorAction.bind(null, advisor.username), {});
  const teams = groups.filter((group) => group.type === "TEAM" && group.active);
  const triple = groups.filter((group) => group.type === "TRIPLE_21" && group.active);
  const formId = `closure-assignment-${advisor.username}`;
  const setFormValue = (name: string, value: string) => {
    const field = document.getElementById(`${formId}-${name}`) as HTMLInputElement | null;
    if (field) field.value = value;
  };

  return <div role="row" className="grid gap-4 border-b border-stone-100 p-4 last:border-0 dark:border-carbon-800 sm:grid-cols-2 lg:grid-cols-[minmax(190px,1.1fr)_repeat(3,minmax(150px,1fr))_130px] lg:items-center">
    <div role="cell" className="min-w-0 self-center"><p className="truncate font-semibold">{advisor.name}</p><p className="text-xs text-ink-mute dark:text-carbon-400">@{advisor.username}{!advisor.active ? " · Inactivo" : ""}</p></div>
    <div role="cell" className="min-w-0"><span className="label">Categoría</span><input id={`${formId}-categoryId`} type="hidden" form={formId} name="categoryId" defaultValue={advisor.categoryId ?? ""}/><CorporateSelect id={`advisor-category-${advisor.username}`} value={advisor.categoryId ?? ""} options={categories.filter((item) => item.active).map((item) => ({ value: item.id, label: item.name }))} placeholder="Selecciona categoría" onValueChange={(value) => setFormValue("categoryId", value)} /></div>
    <div role="cell" className="min-w-0"><span className="label">Team</span><input id={`${formId}-teamId`} type="hidden" form={formId} name="teamId" defaultValue={advisor.teamId ?? ""}/><CorporateSelect id={`advisor-team-${advisor.username}`} value={advisor.teamId ?? ""} options={teams.map((item) => ({ value: item.id, label: item.name }))} placeholder="Sin Team" onValueChange={(value) => setFormValue("teamId", value)} /></div>
    <div role="cell" className="min-w-0"><span className="label">Equipo Triple 21</span><input id={`${formId}-triple21GroupId`} type="hidden" form={formId} name="triple21GroupId" defaultValue={advisor.triple21GroupId ?? ""}/><CorporateSelect id={`advisor-triple-${advisor.username}`} value={advisor.triple21GroupId ?? ""} options={triple.map((item) => ({ value: item.id, label: item.name }))} placeholder="Sin equipo" onValueChange={(value) => setFormValue("triple21GroupId", value)} /></div>
    <div role="cell" className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1 lg:justify-end">
      <form id={formId} action={action} className="flex flex-wrap items-center gap-2"><SaveAssignmentButton/>{state.error && <p role="alert" className="w-full text-xs text-red-600 dark:text-red-300">{state.error}</p>}{state.ok && <p role="status" className="w-full inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"><svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>Guardado</p>}</form>
    </div>
  </div>;
}

export function ClosureAdvisorAssignments({ advisors, categories, groups }: { advisors: Advisor[]; categories: ClosureCategory[]; groups: ClosureGroup[] }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const filteredAdvisors = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es");
    if (!normalized) return advisors;
    return advisors.filter((advisor) => `${advisor.name} ${advisor.username}`.toLocaleLowerCase("es").includes(normalized));
  }, [advisors, query]);
  const pageCount = Math.max(1, Math.ceil(filteredAdvisors.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleAdvisors = filteredAdvisors.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const firstItem = filteredAdvisors.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const lastItem = Math.min(currentPage * PAGE_SIZE, filteredAdvisors.length);

  return <section role="table" aria-label="Asignación de asesores de cierres" className="panel relative overflow-visible">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 p-5 dark:border-carbon-800">
      <div><h2 className="font-semibold">Asignación de asesores</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Asigna una categoría para habilitar sus cierres. Team y Triple 21 son opcionales.</p></div>
      <label className="block w-full sm:max-w-xs"><span className="sr-only">Buscar asesor</span><div className="relative"><svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.75" cy="8.75" r="5.75" stroke="currentColor" strokeWidth="1.5"/><path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg><input className="input pl-9" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Buscar por nombre o usuario" /></div></label>
    </header>
    <div role="row" className="hidden grid-cols-[minmax(190px,1.1fr)_repeat(3,minmax(150px,1fr))_130px] gap-4 border-b border-stone-200 bg-stone-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-mute dark:border-carbon-800 dark:bg-carbon-950/50 dark:text-carbon-400 lg:grid"><span role="columnheader">Asesor</span><span role="columnheader">Categoría</span><span role="columnheader">Team</span><span role="columnheader">Equipo Triple 21</span><span role="columnheader" className="text-right">Acciones</span></div>
    {visibleAdvisors.map((advisor) => <AssignmentRow key={advisor.username} advisor={advisor} categories={categories} groups={groups} />)}
    {!filteredAdvisors.length && <p className="p-8 text-center text-sm text-ink-mute dark:text-carbon-400">{advisors.length ? "No hay asesores que coincidan con la búsqueda." : "No hay asesores registrados en esta oficina."}</p>}
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 p-4 dark:border-carbon-800">
      <p className="text-sm text-ink-mute dark:text-carbon-400">Mostrando {firstItem}–{lastItem} de {filteredAdvisors.length} asesores</p>
      <nav aria-label="Paginación de asesores" className="flex items-center gap-2">
        <button type="button" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gold-700 text-gold-800 transition hover:bg-gold-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gold-400 dark:text-gold-300 dark:hover:bg-carbon-800" aria-label="Página anterior"><svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m12 4-6 6 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
        <span aria-live="polite" className="min-w-20 text-center text-sm font-medium">Página {currentPage} de {pageCount}</span>
        <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gold-700 text-gold-800 transition hover:bg-gold-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gold-400 dark:text-gold-300 dark:hover:bg-carbon-800" aria-label="Página siguiente"><svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m8 4 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></button>
      </nav>
    </footer>
  </section>;
}
