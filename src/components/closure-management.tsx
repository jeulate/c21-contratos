"use client";

import { ModalViewport } from "@/components/modal-viewport";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { changeOfficeClosureStatus, markClosureReviewNotificationReadAction, submitObservedClosureCorrection, updateClosureContactDetailsAction } from "@/app/actions";
import type { FormState } from "@/app/actions";
import type { Closure, ClosureStatus } from "@/lib/closures";
import { CorporateSelect } from "@/components/corporate-select";
import { DashboardDateRangePicker } from "@/components/dashboard-date-range-picker";
import { filterClosures, readClosureDateRange, type ClosureDateRange } from "@/lib/closure-filters";
import { ClosureReviewDialog, type ClosureReviewAction } from "@/components/closure-review-dialog";
import { closureReferenceCode } from "@/lib/closure-presentation";
import { compressBrowserImageToWebp } from "@/lib/compress-browser-image";

const statusLabels: Record<ClosureStatus, string> = { pendiente_revision: "Pendiente", observado: "Observado", verificado: "Verificado", rechazado: "Rechazado", anulado: "Anulado" };
const closureStatusOptions: { value: "todos" | ClosureStatus; label: string }[] = [
  { value: "todos", label: "Todos los estados" },
  { value: "pendiente_revision", label: "Pendientes" },
  { value: "observado", label: "Observados" },
  { value: "verificado", label: "Verificados" },
  { value: "rechazado", label: "Rechazados" },
  { value: "anulado", label: "Anulados" },
];
const closurePageSizeOptions = [10, 20, 50].map((size) => ({ value: String(size), label: String(size) }));
const statusStyles: Record<ClosureStatus, string> = {
  pendiente_revision: "bg-gold-100 text-gold-900 dark:bg-gold-500/15 dark:text-gold-200",
  observado: "bg-orange-100 text-orange-900 dark:bg-orange-500/15 dark:text-orange-200",
  verificado: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200",
  rechazado: "bg-red-100 text-red-900 dark:bg-red-500/15 dark:text-red-200",
  anulado: "bg-carbon-200 text-carbon-900 dark:bg-carbon-700 dark:text-carbon-100",
};
const dateLabel = (date: string) => new Intl.DateTimeFormat("es-BO", { dateStyle: "medium", timeZone: "America/La_Paz" }).format(new Date(`${date.slice(0, 10)}T12:00:00`));
const dateTimeLabel = (dateTime: string) => new Intl.DateTimeFormat("es-BO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/La_Paz" }).format(new Date(dateTime));
const money = (amount: number) => `Bs ${amount.toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type ZoomTarget = { src: string; label: string } | null;

export function ClosureManagement({ closures, canManage, canCorrect = false, canExport = true, currentUsername, officeNames = {}, detailOnly = false, advisorPhotoUrl }: {
  closures: Closure[];
  canManage: boolean;
  canCorrect?: boolean;
  canExport?: boolean;
  currentUsername?: string;
  officeNames?: Record<string, string>;
  detailOnly?: boolean;
  advisorPhotoUrl?: string;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(closures[0]?.id ?? "");
  const [filter, setFilter] = useState<"todos" | ClosureStatus>("todos");
  const [search, setSearch] = useState("");
  const [dateRange, setDateRange] = useState<ClosureDateRange>();
  const [dateError, setDateError] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [reviewAction, setReviewAction] = useState<ClosureReviewAction | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [reason, setReason] = useState("");
  const [receiptReplacementRequired, setReceiptReplacementRequired] = useState(false);
  const [notice, setNotice] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const [exporting, setExporting] = useState(false);
  const [correctionPending, startCorrection] = useTransition();
  const [correctionState, setCorrectionState] = useState<FormState>({});
  const [correctionReceipts, setCorrectionReceipts] = useState<Record<string, File>>({});
  const [correctionUploadError, setCorrectionUploadError] = useState("");
  const [contactState, setContactState] = useState<FormState>({});
  const [contactPending, startContactUpdate] = useTransition();
  const [zoomTarget, setZoomTarget] = useState<ZoomTarget>(null);
  const [zoom, setZoom] = useState(1);

  const filtered = useMemo(
    () => filterClosures(closures, { status: filter, search, range: dateRange }),
    [closures, filter, search, dateRange],
  );

  const applyDateRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!event.currentTarget.checkValidity()) return;
    const data = new FormData(event.currentTarget);
    const range = readClosureDateRange(String(data.get("from") ?? ""), String(data.get("to") ?? ""));
    if (!range) {
      setDateError("Selecciona un periodo válido.");
      return;
    }
    setDateRange(range);
    setDateError("");
    setPage(1);
  };

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selected = closures.find((item) => item.id === selectedId) ?? visible[0] ?? filtered[0];
  const selectedClosureId = selected?.id;
  const selectedStatus = selected?.status;
  const selectedReceiptsComplete = Boolean(selected && (selected.calculationType === "TEAM" ? selected.officeReceipt && selected.teamLeaderReceipt : selected.paymentReceipt));
  const advisorCanCorrect = Boolean(canCorrect && selected?.registeredBy === currentUsername && selected?.status === "observado");

  useEffect(() => {
    if (detailOnly && canCorrect && selectedClosureId && ["observado", "verificado", "rechazado", "anulado"].includes(selectedStatus ?? "")) void markClosureReviewNotificationReadAction(selectedClosureId);
  }, [canCorrect, detailOnly, selectedClosureId, selectedStatus]);

  const openReview = (status: ClosureReviewAction) => {
    setReason("");
    setReceiptReplacementRequired(false);
    setReviewError("");
    setNotice({});
    setReviewAction(status);
  };

  const closeReview = () => {
    if (pending) return;
    setReviewAction(null);
    setReviewError("");
  };

  const submitReview = () => {
    if (!selected || !reviewAction) return;
    setReviewError("");
    startTransition(async () => {
      try {
        const result = await changeOfficeClosureStatus(selected.id, reviewAction, reason, reviewAction === "observado" && receiptReplacementRequired);
        if (result.error) {
          setReviewError(result.error);
          return;
        }
        setNotice(result);
        setReviewAction(null);
        setReason("");
        setReceiptReplacementRequired(false);
        router.refresh();
      } catch {
        setReviewError("No se pudo guardar la revisión. Inténtalo nuevamente.");
      }
    });
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams({ status: filter, q: search });
      if (dateRange) {
        params.set("from", dateRange.from);
        params.set("to", dateRange.to);
      }
      const response = await fetch(`/api/cierres/exportar?${params}`, { cache: "no-store" });
      if (!response.ok) throw new Error("No se pudo generar el archivo Excel.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `control-cierres-c21-${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setNotice({ error: error instanceof Error ? error.message : "No se pudo exportar el archivo." });
    } finally {
      setExporting(false);
    }
  };

  const submitCorrection = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCorrectionState({});
    const formData = new FormData(event.currentTarget);
    for (const [slot, file] of Object.entries(correctionReceipts)) {
      const fieldName = slot === "payment" ? "paymentReceipt" : slot === "office" ? "officeReceipt" : "teamLeaderReceipt";
      formData.set(fieldName, file);
    }
    startCorrection(async () => {
      const result = await submitObservedClosureCorrection({}, formData);
      setCorrectionState(result);
      if (result.ok) router.refresh();
    });
  };

  const submitContactDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    setContactState({});
    const formData = new FormData(event.currentTarget);
    startContactUpdate(async () => {
      const result = await updateClosureContactDetailsAction(selected.id, formData);
      setContactState(result);
      if (result.ok) router.refresh();
    });
  };

  const compressCorrectionReceipt = async (slot: string, file?: File) => {
    if (!file) return;
    setCorrectionUploadError("");
    try {
      const compressed = await compressBrowserImageToWebp(file);
      setCorrectionReceipts((previous) => ({ ...previous, [slot]: compressed }));
    } catch (error) {
      setCorrectionUploadError(error instanceof Error ? error.message : "No se pudo optimizar el comprobante.");
    }
  };

  const showZoom = (src: string, label: string) => {
    setZoom(1);
    setZoomTarget({ src, label });
  };

  return <div className="space-y-5">
    {!detailOnly && <>
    <section className="panel min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-5 dark:border-carbon-800">
        <div><h2 className="font-semibold">Cierres registrados</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Consulta, filtra y revisa las declaratorias de cierre.</p></div>
        <span className="rounded-full bg-gold-50 px-3 py-1 text-xs font-semibold text-gold-800 dark:bg-gold-500/10 dark:text-gold-200">{closures.length} registros</span>
      </header>
      {canManage && canExport && (
        <form onSubmit={applyDateRange} className="flex flex-wrap items-end gap-3 border-b border-stone-200 p-4 dark:border-carbon-800">
          <DashboardDateRangePicker from={dateRange?.from ?? ""} to={dateRange?.to ?? ""} />
          <button type="submit" className="btn-ghost min-h-[42px]">Filtrar fechas</button>
          {dateRange && (
            <button type="button" className="btn-secondary min-h-[42px]" onClick={() => {
              setDateRange(undefined);
              setDateError("");
              setPage(1);
            }}>Quitar periodo</button>
          )}
          {dateError && <p role="alert" className="w-full text-sm text-red-700 dark:text-red-300">{dateError}</p>}
        </form>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)] items-start gap-3 border-b border-stone-200 p-4 dark:border-carbon-800 sm:flex sm:flex-wrap sm:items-end">
        <label className="col-span-full min-w-0 sm:min-w-40 sm:flex-1"><span className="label">Buscar</span><input className="input" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="ID, inmueble o asesor" /></label>
        <div className="min-w-0 sm:w-48">
          <label htmlFor="closure-status-filter" className="label">Estado</label>
          <CorporateSelect
            id="closure-status-filter"
            value={filter}
            options={closureStatusOptions}
            triggerClassName="min-h-[42px]"
            menuClassName="max-sm:static max-sm:mt-2"
            onValueChange={(value) => {
              const option = closureStatusOptions.find((item) => item.value === value);
              if (!option) return;
              setFilter(option.value);
              setPage(1);
            }}
          />
        </div>
        {canExport && <button type="button" onClick={() => void exportExcel()} disabled={exporting || filtered.length === 0} className="btn-export-excel col-span-full"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>{exporting ? "Preparando Excel…" : "Exportar a Excel"}</button>}
      </div>
      {closures.length === 0 ? <div className="p-12 text-center"><p className="font-semibold">No hay cierres registrados</p><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Las nuevas declaratorias aparecerán aquí.</p></div> : filtered.length === 0 ? <div className="p-12 text-center text-sm text-ink-mute">No se encontraron cierres con esos filtros.</div> : <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1250px] text-left text-xs">
            <thead className="bg-stone-50 text-[10px] uppercase tracking-wide text-ink-mute dark:bg-carbon-900 dark:text-carbon-400"><tr>{["ID cierre", "ID inmueble", "Fecha", "Captador", "Colocador", "Dirección", "Tipo", "Monto", "Comisión", "% categoría", "Pago asesor", "Exclusiva", "Estado", "Acciones"].map((label) => <th key={label} className="px-3 py-3">{label}</th>)}</tr></thead>
            <tbody>{visible.map((item) => <tr key={item.id} className="border-t border-stone-100 hover:bg-stone-50 dark:border-carbon-800 dark:hover:bg-carbon-800/50">
              <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-gold-800 dark:text-gold-200">{closureReferenceCode(item.id)}</td><td className="whitespace-nowrap px-3 py-3 font-mono">{item.propertyId}</td><td className="whitespace-nowrap px-3 py-3">{dateLabel(item.closingDate)}</td><td className="max-w-36 px-3 py-3">{item.captadorName}</td><td className="max-w-36 px-3 py-3">{item.colocadorName}</td><td className="max-w-64 px-3 py-3">{item.propertyAddress}</td><td className="whitespace-nowrap px-3 py-3">{item.transactionType}</td><td className="whitespace-nowrap px-3 py-3">{money(item.transactionAmount * (item.exchangeRate || 1))}</td><td className="whitespace-nowrap px-3 py-3">{money(item.commissionAmount)}</td><td className="whitespace-nowrap px-3 py-3">{item.advisorCategoryPercent}%</td><td className="whitespace-nowrap px-3 py-3">{money(item.advisorPayment)}</td><td className="px-3 py-3">{item.exclusive ? "Sí" : "No"}</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${statusStyles[item.status]}`}>{statusLabels[item.status]}</span></td><td className="px-3 py-3"><button type="button" onClick={() => router.push(`/cierres/${item.id}`)} className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>Ver</button></td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </section>
    <footer className="panel flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
        event.preventDefault();
        const size = String(new FormData(event.currentTarget).get("perPage"));
        if (!closurePageSizeOptions.some((option) => option.value === size)) return;
        setPageSize(Number(size));
        setPage(1);
      }}>
        <label htmlFor="closure-page-size" className="text-xs text-ink-mute dark:text-carbon-400">Filas por página</label>
        <div className="w-24">
          <CorporateSelect id="closure-page-size" name="perPage" defaultValue={String(pageSize)} options={closurePageSizeOptions} menuPlacement="top" triggerClassName="min-h-10 h-10 px-3" />
        </div>
        <button type="submit" className="btn-ghost px-3 py-2 text-xs">Aplicar</button>
      </form>
      <nav aria-label="Paginación de cierres" className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="btn-ghost px-3 py-2 text-xs">Anterior</button>
        <span aria-live="polite" className="min-w-24 text-center text-xs tabular-nums text-ink-mute dark:text-carbon-400">Página {currentPage} de {pageCount}</span>
        <button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} className="btn-ghost px-3 py-2 text-xs">Siguiente</button>
      </nav>
    </footer>
    </>}

    {detailOnly && selected && <section className="panel min-w-0 p-5 sm:p-7"><div className="mb-5"><button type="button" onClick={() => router.push("/cierres")} className="btn-secondary inline-flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6M9 12h12"/></svg>Volver a cierres</button></div><div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-stone-50 p-5 dark:bg-carbon-800/60"><div className="flex min-w-0 items-center gap-4">{advisorPhotoUrl ? <Image unoptimized src={advisorPhotoUrl} alt={`Foto de ${selected.registeredByName}`} width={76} height={76} className="h-16 w-16 shrink-0 rounded-full object-cover ring-2 ring-gold-500/40"/> : <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gold-100 text-lg font-semibold text-gold-900 dark:bg-gold-500/20 dark:text-gold-100">{selected.registeredByName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div>}<div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">Cierre {closureReferenceCode(selected.id)}</p><h2 className="mt-1 truncate text-xl font-semibold">{selected.registeredByName}</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Asesor{officeNames[selected.officeId] ? ` · ${officeNames[selected.officeId]}` : ""}</p><p className="mt-1 text-xs text-ink-mute dark:text-carbon-300"><span className="font-semibold">Enviado a revisión:</span> <time dateTime={selected.createdAt}>{dateTimeLabel(selected.createdAt)}</time></p></div></div><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusStyles[selected.status]}`}>{statusLabels[selected.status]}</span></div><div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-gold-200 bg-gold-50/70 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><div className="mr-auto"><p className="text-xs font-semibold uppercase tracking-wider text-gold-800 dark:text-gold-200">ID del inmueble {selected.propertyId}</p><p className="mt-1 text-lg font-semibold">{selected.transactionType} · {money(selected.transactionAmount * (selected.exchangeRate || 1))}</p><p className="text-sm text-ink-mute dark:text-carbon-300">{selected.propertyAddress}</p></div><span className="rounded-lg bg-white px-3 py-2 text-xs font-medium text-ink dark:bg-carbon-900">Cierre {dateLabel(selected.closingDate)}</span></div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">{[["Tipo de inmueble", selected.propertyType ?? "No indicado"], ["Fecha de cierre", dateLabel(selected.closingDate)], ["Monto transacción", `${money(selected.transactionAmount)} · T.C. ${selected.exchangeRate || 1}`], ["Base de comisión", `${money(selected.commissionBaseAmount ?? 0)} · ${selected.commissionBasePercent ?? 0}%`], ["Comisión total", money(selected.commissionAmount)], ["Pago real al asesor", money(selected.advisorPayment)], ["Categoría", selected.categoryNameSnapshot ?? "Sin categoría"], ["Captador", `${selected.captadorName}${selected.captadorExternal ? " · externo" : ""} · ${selected.captadorOffice ?? "oficina no indicada"} · ${selected.captadorPhone ?? "sin teléfono"}`], ["Colocador", `${selected.colocadorName}${selected.colocadorExternal ? " · externo" : ""} · ${selected.colocadorOffice ?? "oficina no indicada"} · ${selected.colocadorPhone ?? "sin teléfono"}`], ["Propietario", selected.ownerName || selected.ownerPhone ? `${selected.ownerName || "Nombre pendiente"} · ${selected.ownerPhone || "teléfono pendiente"}` : "Pendiente de completar por Administración"], ["Cliente", selected.clientName || selected.clientPhone ? `${selected.clientName || "Nombre pendiente"} · ${selected.clientPhone || "teléfono pendiente"}` : "Pendiente de completar por Administración"], ["Rol", selected.registrationRole], ["Exclusiva", selected.exclusive ? "Sí" : "No"], ["Oficina nacional", `${money(selected.nationalOfficePayment)} · ${selected.nationalOfficePercent}%`], ["Oficina local / Team", money(selected.localOfficePayment)], ...(selected.calculationType === "TEAM" ? [["Team", selected.teamNameSnapshot ?? "Sin Team"], ["Team Leader", selected.teamLeaderNameSnapshot ?? "Sin asignar"], ["Pago Team Leader", money(selected.teamLeaderPayment ?? 0)]] : [])].map(([label, value]) => <div key={label} className="rounded-xl bg-stone-50 p-3 dark:bg-carbon-800/70"><p className="text-[11px] text-ink-mute dark:text-carbon-400">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>)}</div>
      {canManage && ["pendiente_revision", "observado"].includes(selected.status) && <form onSubmit={submitContactDetails} className="mt-5 rounded-xl border border-gold-200 bg-gold-50/50 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><h3 className="text-sm font-semibold">Completar datos de propietario y cliente</h3><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Administra aquí los datos opcionales que no se solicitan al asesor según su rol. Para guardar un contacto, completa nombre y teléfono.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label><span className="label">Nombre del propietario</span><input className="input" name="ownerName" maxLength={120} defaultValue={selected.ownerName}/></label><label><span className="label">Teléfono del propietario</span><input className="input" name="ownerPhone" maxLength={40} defaultValue={selected.ownerPhone}/></label><label><span className="label">Nombre del cliente</span><input className="input" name="clientName" maxLength={120} defaultValue={selected.clientName}/></label><label><span className="label">Teléfono del cliente</span><input className="input" name="clientPhone" maxLength={40} defaultValue={selected.clientPhone}/></label></div><button type="submit" disabled={contactPending} className="btn mt-4 inline-flex items-center gap-2 shadow-md shadow-gold-900/20">{contactPending ? "Guardando…" : "Guardar datos de contacto"}</button>{contactState.error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{contactState.error}</p>}{contactState.ok && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{contactState.ok}</p>}</form>}
      {selected.propertyUrl && <a href={selected.propertyUrl} target="_blank" rel="noreferrer" className="btn-secondary mt-4 inline-flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M14 4h6v6m-11 4L20 4M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>Abrir publicación del inmueble</a>}
      <section className="mt-6 rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><h3 className="text-sm font-semibold">Pagos y comprobantes</h3>{selected.commissionAccountSnapshot && <div className="mt-3 rounded-xl border border-stone-200 bg-white p-3 text-xs dark:border-carbon-700 dark:bg-carbon-900"><p className="font-semibold">Cuenta de destino</p><p className="mt-1">{selected.commissionAccountSnapshot.bank} · {selected.commissionAccountSnapshot.account}</p><p>{selected.commissionAccountSnapshot.holder} · NIT/CI {selected.commissionAccountSnapshot.taxId}</p></div>}<div className="mt-3 grid gap-3 sm:grid-cols-2">{(selected.calculationType === "TEAM" ? [{ slot: "office", label: "Pago a oficina", amount: selected.localOfficePayment, evidence: selected.officeReceipt }, { slot: "team-leader", label: `Pago a Team Leader${selected.teamLeaderNameSnapshot ? ` · ${selected.teamLeaderNameSnapshot}` : ""}`, amount: selected.teamLeaderPayment ?? 0, evidence: selected.teamLeaderReceipt }] : [{ slot: "payment", label: "Pago de comisión", amount: selected.commissionAmount, evidence: selected.paymentReceipt }]).map(({ slot, label, amount, evidence }) => <div key={slot} className="rounded-xl border border-stone-200 bg-white p-3 dark:border-carbon-700 dark:bg-carbon-900"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium">{label}</p><p className="text-xs font-semibold text-gold-700 dark:text-gold-300">{money(amount)}</p></div>{evidence ? <><button type="button" onClick={() => showZoom(`/api/cierres/${selected.id}/comprobantes/${slot}`, label)} className="mt-3 block w-full overflow-hidden rounded-lg border border-stone-200 dark:border-carbon-700" aria-label={`Ampliar ${label}`}><Image unoptimized width={960} height={640} src={`/api/cierres/${selected.id}/comprobantes/${slot}`} alt={`Comprobante: ${label}`} className="max-h-72 w-full object-contain"/></button><button type="button" onClick={() => showZoom(`/api/cierres/${selected.id}/comprobantes/${slot}`, label)} className="mt-2 text-xs font-semibold text-gold-700 underline dark:text-gold-300">Ampliar y usar zoom</button><p className="mt-1 text-[11px] text-ink-mute dark:text-carbon-400">{evidence.fileName} · {(evidence.size / 1024).toFixed(0)} KB</p></> : <p className="mt-3 text-xs text-red-600 dark:text-red-300">Comprobante faltante</p>}</div>)}</div></section>

      <section className="mt-5 rounded-xl border border-stone-200 p-4 dark:border-carbon-700"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold">Historial de envío y revisión</h3><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Fechas y horas en la zona horaria de Bolivia.</p></div><span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-ink-mute dark:bg-carbon-800 dark:text-carbon-300">{selected.history.length} {selected.history.length === 1 ? "registro" : "registros"}</span></div><ol className="mt-4 space-y-0">{selected.history.map((entry, index) => { const title = index === 0 ? "Declaración enviada a revisión" : entry.status === "pendiente_revision" ? "Cierre corregido y reenviado" : `Cierre ${statusLabels[entry.status].toLocaleLowerCase("es")}`; const actor = index === 0 || entry.changedBy === selected.registeredBy ? selected.registeredByName : entry.changedBy; return <li key={`${entry.changedAt}-${index}`} className="relative flex gap-3 pb-5 last:pb-0"><div className="relative flex w-5 shrink-0 justify-center"><span className={`relative z-10 mt-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-carbon-900 ${entry.status === "verificado" ? "bg-emerald-500" : entry.status === "observado" ? "bg-amber-500" : entry.status === "rechazado" || entry.status === "anulado" ? "bg-rose-500" : "bg-gold-500"}`}/>{index < selected.history.length - 1 && <span className="absolute top-4 h-full w-px bg-stone-200 dark:bg-carbon-700"/>}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="text-sm font-semibold">{title}</p><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusStyles[entry.status]}`}>{index === 0 ? "Enviado" : statusLabels[entry.status]}</span></div><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{actor} · <time dateTime={entry.changedAt}>{dateTimeLabel(entry.changedAt)}</time></p>{entry.notes && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-50 p-3 text-xs text-ink dark:bg-carbon-800 dark:text-carbon-200">{entry.notes}</p>}</div></li>; })}</ol></section>

      {selected.status === "observado" && <div className="mt-5 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-950 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-100"><strong>Observación administrativa:</strong><p className="mt-1 whitespace-pre-wrap">{selected.rejectionReason || "Revisa los datos y vuelve a enviar el cierre."}</p></div>}
      {(selected.status === "rechazado" || selected.status === "anulado") && <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-100"><strong>{selected.status === "anulado" ? "Cierre anulado:" : "Cierre rechazado:"}</strong><p className="mt-1 whitespace-pre-wrap">{selected.rejectionReason || "Sin detalle."}</p><p className="mt-2 text-xs">Este estado es definitivo y no permite editar ni reenviar el cierre.</p></div>}

      {canManage && ["pendiente_revision", "observado"].includes(selected.status) && <div className="mt-6 rounded-xl border border-stone-200 p-4 dark:border-carbon-700">
        <h3 className="font-semibold">Revisión administrativa</h3>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Selecciona una acción para revisar y confirmar el cambio.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => openReview("observado")} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50">Observar y devolver</button>
          <button type="button" disabled={pending || !selectedReceiptsComplete} onClick={() => openReview("verificado")} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Verificar y aprobar</button>
          <button type="button" disabled={pending} onClick={() => openReview("rechazado")} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50">Rechazar</button>
          <button type="button" disabled={pending} onClick={() => openReview("anulado")} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">Anular cierre</button>
        </div>
        {!selectedReceiptsComplete && <p className="mt-2 text-xs text-ink-mute dark:text-carbon-400">Para verificar, debe estar cargado cada comprobante requerido.</p>}
        {notice.error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{notice.error}</p>}
        {notice.ok && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{notice.ok}</p>}
      </div>}
      {canManage && reviewAction && <ClosureReviewDialog action={reviewAction} reference={closureReferenceCode(selected.id)}
        reason={reason} onReasonChange={setReason} replacement={receiptReplacementRequired}
        onReplacementChange={setReceiptReplacementRequired} pending={pending} error={reviewError}
        onClose={closeReview} onConfirm={submitReview}/>}
      {!canManage && !canCorrect && <p className="mt-6 rounded-xl bg-stone-50 p-4 text-sm text-ink-mute dark:bg-carbon-800 dark:text-carbon-300">Vista de consulta. El personal autorizado de la oficina gestiona la revisión.</p>}

      {advisorCanCorrect && <form onSubmit={submitCorrection} className="mt-6 rounded-xl border border-orange-200 bg-orange-50/50 p-4 dark:border-orange-500/20 dark:bg-orange-500/5">
        <h3 className="font-semibold">Corrige y reenvía el cierre</h3>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Actualiza lo indicado por Administración. El cálculo se vuelve a validar.{selected.receiptReplacementRequired ? " Administración solicitó una nueva foto de cada comprobante requerido." : " No necesitas volver a adjuntar los comprobantes, salvo que desees reemplazarlos."}</p>
        <input type="hidden" name="closureId" value={selected.id}/>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label><span className="label">Fecha del cierre</span><input className="input" type="date" name="closingDate" defaultValue={selected.closingDate}/></label>
          <label><span className="label">Monto de la transacción</span><input className="input" type="number" min="0.01" step="0.01" name="transactionAmount" defaultValue={selected.transactionAmount}/></label>
          {selected.transactionCurrency !== "BOB" && <label><span className="label">Tipo de cambio {selected.transactionCurrency === "USD" ? "a bolivianos" : "(opcional)"}</span><input className="input" type="number" min="0.000001" step="0.000001" name="exchangeRate" required={selected.transactionCurrency === "USD"} defaultValue={selected.transactionCurrency === "USD" || selected.exchangeRate !== 1 ? selected.exchangeRate : ""}/></label>}
          <label><span className="label">Exclusividad</span><select className="input" name="exclusive" defaultValue={selected.exclusive ? "si" : "no"}><option value="si">Sí</option><option value="no">No</option></select></label>
          {(selected.registrationRole === "CAPTADOR" || selected.registrationRole === "AMBOS") && <><label><span className="label">Nombre del propietario</span><input className="input" name="ownerName" defaultValue={selected.ownerName}/></label><label><span className="label">Teléfono del propietario</span><input className="input" name="ownerPhone" defaultValue={selected.ownerPhone}/></label></>}
          {(selected.registrationRole === "COLOCADOR" || selected.registrationRole === "AMBOS") && <><label><span className="label">Nombre del cliente</span><input className="input" name="clientName" defaultValue={selected.clientName}/></label><label><span className="label">Teléfono del cliente</span><input className="input" name="clientPhone" defaultValue={selected.clientPhone}/></label></>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(selected.calculationType === "TEAM" ? [{ slot: "office", label: "Comprobante de pago a oficina" }, { slot: "team-leader", label: "Comprobante de pago a Team Leader" }] : [{ slot: "payment", label: "Comprobante del pago de comisión" }]).map(({ slot, label }) => {
            const stateKey = slot === "team-leader" ? "teamLeader" : slot;
            return <label key={slot} className="rounded-xl border border-stone-200 bg-white p-3 dark:border-carbon-700 dark:bg-carbon-900"><span className="label">{label} {selected.receiptReplacementRequired ? <span className="text-red-600 dark:text-red-300">· Requerido</span> : <span className="text-ink-mute dark:text-carbon-400">· Opcional</span>}</span><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => void compressCorrectionReceipt(stateKey, event.target.files?.[0])} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gold-600 file:px-3 file:py-2 file:font-semibold file:text-white"/><span className="mt-2 block text-[11px] text-ink-mute dark:text-carbon-400">{correctionReceipts[stateKey] ? `${correctionReceipts[stateKey].name} · ${(correctionReceipts[stateKey].size / 1024).toFixed(0)} KB optimizados` : "Imagen JPG, PNG o WebP; se comprime en el navegador."}</span></label>;
          })}
        </div>
        {correctionUploadError && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{correctionUploadError}</p>}
        <button type="submit" disabled={correctionPending || (selected.receiptReplacementRequired && (selected.calculationType === "TEAM" ? !correctionReceipts.office || !correctionReceipts.teamLeader : !correctionReceipts.payment))} className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-gold-800 bg-gold-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-gold-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gold-300 dark:bg-gold-300 dark:text-carbon-950 dark:hover:bg-gold-200 dark:focus-visible:ring-offset-carbon-900">{correctionPending ? "Enviando…" : "Guardar correcciones y reenviar"}</button>
        {correctionState.error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{correctionState.error}</p>}{correctionState.ok && <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{correctionState.ok}</p>}
      </form>}
    </section>}

    {zoomTarget && <ModalViewport role="dialog" aria-modal="true" aria-label={`Visor ampliado: ${zoomTarget.label}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-8" onClick={() => setZoomTarget(null)}><section className="flex h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-carbon-900" onClick={(event) => event.stopPropagation()}><header className="flex items-center gap-2 border-b border-stone-200 p-3 dark:border-carbon-700"><h2 className="mr-auto text-sm font-semibold">{zoomTarget.label}</h2><button type="button" className="btn-secondary px-3 py-1.5" onClick={() => setZoom((value) => Math.max(0.75, value - 0.25))} aria-label="Reducir zoom">−</button><span className="min-w-12 text-center text-xs">{Math.round(zoom * 100)}%</span><button type="button" className="btn-secondary px-3 py-1.5" onClick={() => setZoom((value) => Math.min(3, value + 0.25))} aria-label="Aumentar zoom">+</button><button type="button" className="btn-secondary px-3 py-1.5" onClick={() => setZoom(1)}>Ajustar</button><button type="button" className="btn-primary px-3 py-1.5" onClick={() => setZoomTarget(null)}>Cerrar</button></header><div className="flex-1 overflow-auto bg-carbon-950 p-3"><Image unoptimized width={1600} height={1200} src={zoomTarget.src} alt={`Comprobante ampliado: ${zoomTarget.label}`} className="mx-auto h-auto object-contain" style={{ width: `${zoom * 100}%`, maxWidth: "none" }}/></div></section></ModalViewport>}
  </div>;
}
