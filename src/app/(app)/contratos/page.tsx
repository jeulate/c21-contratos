import Link from "next/link";
import { requireSession, isStaff, withSessionTenant } from "@/lib/auth";
import { listContracts, listReadSignedContractNotifications, needsSignedEvidence } from "@/lib/contracts";
import { TEMPLATE_CONTRACT_TYPES, STATES, typeLabel } from "@/lib/contract-types";
import { contractListParams, selectContractList, validContractListPeriod, type ContractListFilters } from "@/lib/contract-list-filters";
import { DashboardDateRangePicker } from "@/components/dashboard-date-range-picker";
import { CorporateSelect } from "@/components/corporate-select";
import { StateBadge } from "@/components/badge";
import { AdvisorObservationNotifications } from "@/components/advisor-observation-notifications";
import { AdvisorSignedContractNotifications } from "@/components/advisor-signed-contract-notifications";

import { ContractActionIcon, contractActionClass } from "@/components/contract-action-icon";
import { SignedEvidenceReminderButton } from "@/components/signed-evidence-reminder-button";

const pageSizeOptions = [10, 20, 50, 100];

export default async function ContratosPage({ searchParams }: { searchParams: Promise<ContractListFilters & { page?: string; perPage?: string }> }) {
  const s = await requireSession();
  return withSessionTenant(s, async () => {
  const filters = await searchParams;
  const staff = isStaff(s);
  const all = await listContracts(staff ? undefined : { asesor: s.username });
  const readSignedNotifications = s.role === "asesor" ? await listReadSignedContractNotifications(s.username) : [];
  const observedCount = s.role === "asesor" ? all.filter((contract) => contract.estado === "observado").length : 0;
  const selectedType = TEMPLATE_CONTRACT_TYPES.some((type) => type.id === filters.tipo) ? filters.tipo : "";
  const typeOptions = [
    { value: "", label: "Todos los tipos" },
    ...TEMPLATE_CONTRACT_TYPES.map((type) => ({ value: type.id, label: type.label })),
  ];
  const stateOptions = [
    { value: "", label: "Todos los estados" },
    ...STATES.map((state) => ({ value: state.id, label: state.label })),
  ];
  const validPeriod = validContractListPeriod(filters.from, filters.to);
  const appliedFilters = {
    q: filters.q,
    tipo: selectedType,
    estado: STATES.some((state) => state.id === filters.estado) ? filters.estado : "",
    from: validPeriod ? filters.from : "",
    to: validPeriod ? filters.to : "",
  };
  const rows = validPeriod ? selectContractList(all, appliedFilters) : [];
  const exportParams = contractListParams(appliedFilters);
  exportParams.set("format", "xlsx");
  exportParams.set("report", "contracts");
  const requestedPageSize = Number(filters.perPage);
  const pageSize = pageSizeOptions.includes(requestedPageSize) ? requestedPageSize : 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const requestedPage = Number(filters.page);
  const currentPage = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pageCount) : 1;
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstVisible = rows.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastVisible = Math.min(currentPage * pageSize, rows.length);
  const pageHref = (page: number) => {
    const params = contractListParams(appliedFilters);
    params.set("perPage", String(pageSize));
    params.set("page", String(page));
    return `/contratos?${params.toString()}`;
  };

  const clearPeriodParams = contractListParams({ ...appliedFilters, from: "", to: "" });
  clearPeriodParams.set("perPage", String(pageSize));

  return (
    <div className="space-y-5 sm:space-y-6">
      {observedCount > 0 && <section role="alert" aria-live="assertive" className="flex flex-col gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-gold-500 dark:bg-carbon-900">
        <div>
          <h2 className="text-sm font-bold text-amber-950 dark:text-gold-100">Tienes {observedCount} contrato{observedCount === 1 ? "" : "s"} observado{observedCount === 1 ? "" : "s"}</h2>
          <p className="mt-1 text-sm text-amber-900 dark:text-carbon-200">Legal dejó una observación que requiere tu atención. Abre el contrato para leer el motivo.</p>
        </div>
        <Link href="/contratos?estado=observado" className="btn-ghost shrink-0 border-amber-700 text-amber-900 hover:bg-amber-100 dark:border-gold-500 dark:text-gold-100 dark:hover:bg-carbon-800">Ver observaciones</Link>
      </section>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          {staff && validPeriod && <a href={`/api/export?${exportParams}`} className="btn-export-excel">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" /></svg>
            Exportar a Excel
          </a>}
          {s.role !== "legal" && <Link href="/contratos/nuevo" className="btn gap-2">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
            Nuevo contrato
          </Link>}
        </div>
      </div>

      <AdvisorObservationNotifications contracts={all} isAdvisor={s.role === "asesor"} />
      <AdvisorSignedContractNotifications contracts={all} isAdvisor={s.role === "asesor"} readContractIds={readSignedNotifications} />

      <form className="panel min-w-0">
        <input type="hidden" name="perPage" value={pageSize} />
        <div className="border-b border-stone-200 p-4 dark:border-carbon-800 sm:px-5">
          <div className="flex flex-wrap items-end gap-3">
            <DashboardDateRangePicker from={appliedFilters.from ?? ""} to={appliedFilters.to ?? ""} allowEmpty />
            {(filters.from || filters.to) && <Link href={`/contratos?${clearPeriodParams}`} className="btn-secondary min-h-[42px]">Quitar periodo</Link>}
          </div>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">El periodo usa la fecha del contrato.</p>
          {!validPeriod && <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">Selecciona un periodo válido.</p>}
        </div>
        <div className="grid items-start gap-3 p-4 sm:grid-cols-2 sm:px-5 xl:grid-cols-[minmax(220px,1fr)_minmax(170px,220px)_minmax(160px,200px)_auto] xl:items-end">
          <div className="min-w-0 sm:col-span-2 xl:col-span-1">
            <label className="label" htmlFor="q">Buscar</label>
            <input id="q" name="q" defaultValue={filters.q} placeholder="Cliente, propiedad o código" className="input" />
          </div>
          <div className="min-w-0">
            <label className="label" htmlFor="tipo">Tipo de contrato</label>
            <CorporateSelect id="tipo" name="tipo" defaultValue={selectedType} options={typeOptions} menuClassName="max-sm:static max-sm:mt-2" />
          </div>
          <div className="min-w-0">
            <label className="label" htmlFor="estado">Estado</label>
            <CorporateSelect id="estado" name="estado" defaultValue={appliedFilters.estado ?? ""} options={stateOptions} menuClassName="max-sm:static max-sm:mt-2" />
          </div>
          <button type="submit" className="btn-ghost min-h-11 justify-self-start gap-2 sm:col-span-2 xl:col-span-1">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M7 12h10m-7 6h4" /></svg>
            Filtrar
          </button>
        </div>
      </form>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:px-6">
          <div><h2 className="text-sm font-semibold text-ink dark:text-white">Listado de contratos</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Mostrando {firstVisible}–{lastVisible} de {rows.length} resultado{rows.length === 1 ? "" : "s"}</p></div>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px]">
          <thead className="border-b border-stone-200 bg-stone-50/70 dark:border-carbon-800 dark:bg-carbon-950/50">
            <tr>
              <th className="th">Código</th><th className="th">Tipo</th><th className="th">Cliente</th>
              <th className="th">Propiedad</th>{staff && <th className="th">Asesor</th>}
              <th className="th">Monto</th><th className="th">Estado</th><th className="th">Respaldo</th><th className="th">Fecha</th><th scope="col" className="th">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 dark:divide-carbon-800">
            {pageRows.map((c) => (
              <tr key={c.id} className="transition hover:bg-gold-50/60 dark:hover:bg-carbon-800/50">
                <td className="td"><Link href={`/contratos/${c.id}`} className="font-medium underline decoration-gold-500 underline-offset-2">{c.id}</Link></td>
                <td className="td">{typeLabel(c.tipo)}</td>
                <td className="td font-medium text-ink dark:text-carbon-100">{c.cliente}</td>
                <td className="td max-w-[16rem] truncate">{c.propiedad}</td>
                {staff && <td className="td">{c.asesorNombre}</td>}
                <td className="td tabular-nums">{c.moneda} {c.monto.toLocaleString("es-BO")}</td>
                <td className="td"><StateBadge id={c.estado} /></td>
                <td className="td">
                  {(c.evidenciasFirmadas?.length ?? 0) > 0 ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">
                      <ContractActionIcon name="check" /> Cargado · {c.evidenciasFirmadas?.length}
                    </span>
                  ) : c.estado === "firmado" ? (
                    s.role === "asesor" && needsSignedEvidence(c) ? (
                      <Link href={`/contratos/${c.id}#respaldo-firmado`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-300 bg-rose-100 px-2.5 py-1.5 text-xs font-semibold text-rose-950 hover:bg-rose-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 dark:border-rose-400 dark:bg-rose-300 dark:text-rose-950 dark:hover:bg-rose-200">
                        <ContractActionIcon name="upload" /> Cargar respaldo
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-950 dark:border-rose-600 dark:bg-rose-950 dark:text-rose-200">
                        <ContractActionIcon name="upload" /> Pendiente de carga
                      </span>
                    )
                  ) : c.estado === "anulado" ? (
                    <span className="whitespace-nowrap text-xs font-medium text-ink-soft dark:text-carbon-200">No requerido</span>
                  ) : (
                    <span className="whitespace-nowrap text-xs font-medium text-ink-soft dark:text-carbon-200">Pendiente de aprobación</span>
                  )}
                </td>
                <td className="td tabular-nums">{c.fecha}</td>
                <td className="td">
                  <div className="flex items-start gap-1">
                    <Link href={`/contratos/${c.id}`} className={contractActionClass} title="Ver contrato" aria-label={`Ver contrato ${c.id}`}>
                      <ContractActionIcon name="view" />
                    </Link>
                    {staff && needsSignedEvidence(c) && <SignedEvidenceReminderButton id={c.id} officeId={s.officeId} />}
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={staff ? 10 : 9} className="td py-12 text-center text-ink-mute dark:text-carbon-400">
                {all.length ? "Ningún contrato coincide con el filtro." : "Aún no hay contratos. Crea el primero con «Nuevo contrato»."}
              </td></tr>
            )}
          </tbody>
        </table>
        </div>
      </section>
      <div className="panel flex flex-col gap-3 overflow-visible px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <form action="/contratos" method="get" className="flex flex-wrap items-center gap-2">
            {filters.q?.trim() && <input type="hidden" name="q" value={filters.q.trim()} />}
            {selectedType && <input type="hidden" name="tipo" value={selectedType} />}
            {appliedFilters.estado && <input type="hidden" name="estado" value={appliedFilters.estado} />}
            {appliedFilters.from && <input type="hidden" name="from" value={appliedFilters.from} />}
            {appliedFilters.to && <input type="hidden" name="to" value={appliedFilters.to} />}
            <label htmlFor="perPage" className="text-xs text-ink-mute dark:text-carbon-400">Filas por página</label>
            <div className="w-24">
              <CorporateSelect id="perPage" name="perPage" defaultValue={String(pageSize)} options={pageSizeOptions.map((size) => ({ value: String(size), label: String(size) }))} menuPlacement="top" triggerClassName="min-h-10 h-10 px-3" />
            </div>
            <button type="submit" className="btn-ghost px-3 py-2 text-xs">Aplicar</button>
          </form>
          <nav aria-label="Paginación de contratos" className="flex items-center gap-2">
            {currentPage > 1 ? <Link href={pageHref(currentPage - 1)} className="btn-ghost px-3 py-2 text-xs">Anterior</Link> : <span aria-disabled="true" className="btn-ghost cursor-not-allowed px-3 py-2 text-xs opacity-50">Anterior</span>}
            <span aria-live="polite" className="min-w-24 text-center text-xs tabular-nums text-ink-mute dark:text-carbon-400">Página {currentPage} de {pageCount}</span>
            {currentPage < pageCount ? <Link href={pageHref(currentPage + 1)} className="btn-ghost px-3 py-2 text-xs">Siguiente</Link> : <span aria-disabled="true" className="btn-ghost cursor-not-allowed px-3 py-2 text-xs opacity-50">Siguiente</span>}
          </nav>
      </div>
    </div>
  );
  });
}
