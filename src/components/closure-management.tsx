"use client";

import { useMemo, useState, useTransition } from "react";
import { changeOfficeClosureStatus } from "@/app/actions";
import type { Closure, ClosureStatus } from "@/lib/closures";

const statusLabels: Record<ClosureStatus, string> = { pendiente_revision: "Pendiente de revisión", verificado: "Verificado", rechazado: "Rechazado" };
const dateLabel = (date: string) => new Intl.DateTimeFormat("es-BO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/La_Paz" }).format(new Date(date));

export function ClosureManagement({ closures, canManage, officeNames = {} }: { closures: Closure[]; canManage: boolean; officeNames?: Record<string, string> }) {
  const [selectedId, setSelectedId] = useState(closures[0]?.id ?? "");
  const [filter, setFilter] = useState<"todos" | ClosureStatus>("todos");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const filtered = useMemo(() => closures.filter((item) => filter === "todos" || item.status === filter), [closures, filter]);
  const selected = closures.find((item) => item.id === selectedId) ?? filtered[0];
  const update = (status: ClosureStatus) => {
    if (!selected) return;
    startTransition(async () => {
      const result = await changeOfficeClosureStatus(selected.id, status, reason);
      setNotice(result.error ?? result.ok ?? "");
    });
  };

  return <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.5fr)]">
    <section className="panel min-w-0 overflow-hidden">
      <div className="border-b border-stone-200 p-5 dark:border-carbon-800"><div className="flex items-center justify-between gap-3"><div><h2 className="font-semibold">Declaratorias</h2><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Revisa los cierres enviados por los asesores.</p></div><span className="rounded-full bg-gold-50 px-2.5 py-1 text-xs font-semibold text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">{closures.length}</span></div>
      <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="input mt-4" aria-label="Filtrar cierres"><option value="todos">Todos los estados</option><option value="pendiente_revision">Pendientes</option><option value="verificado">Verificados</option><option value="rechazado">Rechazados</option></select></div>
      <div className="max-h-[70vh] space-y-1 overflow-y-auto p-2">{filtered.map((item) => <button key={`${item.officeId}-${item.id}`} onClick={() => { setSelectedId(item.id); setNotice(""); }} className={`w-full rounded-xl p-4 text-left transition ${selected?.id === item.id ? "bg-gold-50 ring-1 ring-gold-300 dark:bg-gold-500/10 dark:ring-gold-500/30" : "hover:bg-stone-50 dark:hover:bg-carbon-800"}`}><div className="flex items-start justify-between gap-3"><span className="line-clamp-1 text-sm font-semibold">{item.propertyAddress}</span><span className="shrink-0 rounded-full bg-stone-100 px-2 py-1 text-[10px] dark:bg-carbon-800">{statusLabels[item.status]}</span></div><p className="mt-2 text-xs text-ink-mute dark:text-carbon-400">{item.captadorName} · {item.transactionType}</p>{officeNames[item.officeId] && <p className="mt-1 text-[11px] font-medium text-gold-700 dark:text-gold-300">{officeNames[item.officeId]}</p>}<p className="mt-1 text-[11px] text-ink-mute dark:text-carbon-500">{dateLabel(item.createdAt)}</p></button>)}{!filtered.length && <p className="p-8 text-center text-sm text-ink-mute">No hay declaratorias en este filtro.</p>}</div>
    </section>
    {selected ? <section className="panel min-w-0 p-5 sm:p-7"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-gold-700 dark:text-gold-300">{selected.transactionType} · {selected.propertyId}</p>{officeNames[selected.officeId] && <p className="mt-1 text-xs font-semibold text-ink-mute dark:text-carbon-400">Oficina: {officeNames[selected.officeId]}</p>}<h2 className="mt-2 text-xl font-semibold">{selected.propertyAddress}</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Registrado por {selected.registeredByName} · {dateLabel(selected.createdAt)}</p></div><span className="rounded-full bg-gold-50 px-3 py-1.5 text-xs font-semibold text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">{statusLabels[selected.status]}</span></div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">{[["Tipo de inmueble", selected.propertyType ?? "No indicado"], ["Fecha de cierre", selected.closingDate], ["Monto de transacción", `${selected.transactionAmount.toLocaleString("es-BO")} · TC ${selected.exchangeRate}`], ["Base de comisión", `${(selected.commissionBaseAmount ?? 0).toLocaleString("es-BO")} · ${selected.commissionBasePercent ?? 0}%`], ["Comisión total", selected.commissionAmount.toLocaleString("es-BO")], ["Pago estimado al asesor", selected.advisorPayment.toLocaleString("es-BO")], ["Categoría aplicada", selected.categoryNameSnapshot ?? "Sin categoría"], ["Captador", `${selected.captadorName} (${selected.captadorPhone ?? "sin teléfono"})`], ["Colocador", `${selected.colocadorName} (${selected.colocadorPhone ?? "sin teléfono"})`], ["Propietario", `${selected.ownerName} · ${selected.ownerPhone}`], ["Cliente", `${selected.clientName} · ${selected.clientPhone}`], ["Rol de registro", selected.registrationRole], ["Exclusividad", selected.exclusive ? "Sí" : "No"], ...(selected.calculationType === "TEAM" ? [["Team aplicado", selected.teamNameSnapshot ?? "Sin Team"], ["Team Leader", selected.teamLeaderNameSnapshot ?? "Sin asignar"], ["Pago Team Leader", (selected.teamLeaderPayment ?? 0).toLocaleString("es-BO")]] : []), ["Oficina nacional", `${selected.nationalOfficePayment.toLocaleString("es-BO")} · ${selected.nationalOfficePercent}%`], ["Oficina local / Team", selected.localOfficePayment.toLocaleString("es-BO")]].map(([label, value]) => <div key={label} className="rounded-xl bg-stone-50 p-3 dark:bg-carbon-800/70"><p className="text-[11px] text-ink-mute dark:text-carbon-400">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>)}</div>
      {selected.propertyUrl && <a href={selected.propertyUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex text-sm font-medium text-gold-700 underline dark:text-gold-300">Abrir publicación del inmueble</a>}
      <div className="mt-6 rounded-xl border border-gold-200 bg-gold-50/60 p-4 text-sm dark:border-gold-500/20 dark:bg-gold-500/5"><p className="font-semibold">Verificación de comprobantes pendiente</p><p className="mt-1 text-xs leading-5 text-ink-soft dark:text-carbon-300">El cálculo queda guardado con este cierre. La aprobación final se habilitará cuando esté lista la carga privada y revisión de comprobantes.</p></div>
      {canManage && selected.status === "pendiente_revision" && <div className="mt-6"><label htmlFor="rejection-reason" className="label">Motivo para devolver al asesor</label><textarea id="rejection-reason" className="input min-h-24" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Indica qué debe corregirse o completarse."/><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={pending || !reason.trim()} onClick={() => update("rechazado")} className="btn-secondary">Solicitar corrección</button><button type="button" disabled title="Pendiente de comprobantes" className="btn-primary cursor-not-allowed opacity-50">Verificar cierre</button></div></div>}
      {!canManage && <p className="mt-6 rounded-xl bg-stone-50 p-4 text-sm text-ink-mute dark:bg-carbon-800 dark:text-carbon-300">Vista de consulta: el estado actual y las observaciones se muestran aquí. El administrador de oficina gestiona la revisión.</p>}
      {selected.status === "rechazado" && <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200"><strong>Observación:</strong> {selected.rejectionReason}</div>}
      {notice && <p role="status" className="mt-4 text-sm text-ink-soft dark:text-carbon-300">{notice}</p>}
    </section> : <section className="panel grid min-h-64 place-items-center p-8 text-center text-sm text-ink-mute">Selecciona una declaratoria para ver sus detalles.</section>}
  </div>;
}
