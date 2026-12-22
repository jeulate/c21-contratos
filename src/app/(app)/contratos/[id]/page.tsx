import { AdvisorProfileRequiredDialog } from "@/components/advisor-profile-required-dialog";
import { isAdvisorProfileComplete } from "@/lib/advisor-profile";
import { getUser } from "@/lib/users";
import { notFound } from "next/navigation";
import { requireSession, isStaff, canReviewContracts, withSessionTenant } from "@/lib/auth";
import { allowedContractTransitions, getContract, isSignedEvidenceSubmissionLocked, listSignedEvidenceReminderHistory } from "@/lib/contracts";
import { ContractForm } from "@/components/contract-form";
import { StateBadge } from "@/components/badge";
import { ContractStatePanel } from "@/components/contract-state-panel";
import { ContractDocumentPreview } from "@/components/contract-document-preview";
import { ContractEvidenceGallery } from "@/components/contract-evidence-gallery";
import { SignedContractEvidenceUploader } from "@/components/signed-contract-evidence-uploader";
import { ContractDetailsSummary } from "@/components/contract-details-summary";
import { ContractSubmissionConfirmation } from "@/components/contract-submission-confirmation";
import { getContractFormOptions } from "@/lib/contract-form-options";
import { getCurrencyCatalog } from "@/lib/contract-currencies";
import { formatBoliviaDateTime } from "@/lib/format-date-time";

function formatObservationMessage(message: string) {
  return message
    .replace(/[ \t]*•[ \t]*/g, "\n• ")
    .replace(/[ \t]+(?=\d+\.\s)/g, "\n")
    .replace(/\n{2,}(?=•\s)/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export default async function ContratoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enviado?: string }> }) {
  const s = await requireSession();
  return withSessionTenant(s, async () => {
  const staff = isStaff(s);
  const canReview = canReviewContracts(s);
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const c = await getContract(id);
  if (!c || (!isStaff(s) && c.asesor !== s.username)) notFound();
  if (s.role === "legal" && !isAdvisorProfileComplete((await getUser(s.username))?.advisorProfile)) {
    return <AdvisorProfileRequiredDialog purpose="review" />;
  }
  const [formOptions, currencyCatalog] = await Promise.all([getContractFormOptions(), getCurrencyCatalog()]);
  const reminders = await listSignedEvidenceReminderHistory(c.id);
  const senders = new Map(await Promise.all([...new Set(reminders.map(({ by }) => by))].map(async (username) => {
    const user = await getUser(username);
    return [username, user?.name ?? username] as const;
  })));
  const timeline = [
    ...c.history.map((entry, index) => ({
      ...entry,
      changes: entry.changes.map((change) => change
        .replace(/^Cambi[?�] estado de /u, "Cambió estado de ")
        .replace(/^Motivo: Aprobaci[?�]n ficticia para prueba local\.$/u, "Motivo: Aprobación ficticia para prueba local.")),
      key: `history-${index}`,
      isInitial: index === 0,
      isReminder: false,
    })),
    ...reminders.map((reminder) => ({
      at: reminder.at,
      by: reminder.by,
      changes: ["Recordatorio de respaldo enviado", reminder.message],
      key: reminder.id,
      isInitial: false,
      isReminder: true,
    })),
  ].reverse().sort((a, b) => b.at.localeCompare(a.at));
  const observations = c.observations?.length ? c.observations : c.observacion ? [{
    id: `legacy-${c.id}`,
    message: c.observacion,
    by: c.updatedBy,
    at: c.updatedAt,
  }] : [];
  return (
    <div className="mx-auto w-full max-w-none space-y-5">
      {s.role === "asesor" && query.enviado === "1" && <ContractSubmissionConfirmation contractId={c.id} />}
      {s.role === "asesor" && observations.length > 0 && <section aria-label="Observaciones legales" className="space-y-3">
        {observations.map((observation) => <article key={observation.id} role="alert" className={`rounded-xl border p-4 shadow-sm ${observation.resolvedAt ? "border-stone-300 bg-stone-50 dark:border-carbon-700 dark:bg-carbon-900" : "border-amber-500 bg-amber-50 dark:border-gold-500/50 dark:bg-gold-500/10"}`}>
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg font-bold ${observation.resolvedAt ? "bg-stone-200 text-ink-soft dark:bg-carbon-800 dark:text-carbon-200" : "bg-amber-200 text-amber-900 dark:bg-gold-500/20 dark:text-gold-200"}`}>{observation.resolvedAt ? "✓" : "!"}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-ink dark:text-white">{observation.resolvedAt ? "Observación atendida" : "Observación de Legal · requiere tu atención"}</h2>
                {observation.resolvedAt && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-ink-soft dark:bg-carbon-800 dark:text-carbon-200">Atendida</span>}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft dark:text-carbon-200">{formatObservationMessage(observation.message)}</p>
              <p className="mt-2 text-xs text-ink-mute dark:text-carbon-400">{observation.by} · {formatBoliviaDateTime(observation.at)}</p>
            </div>
          </div>
        </article>)}
      </section>}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white px-5 py-4 dark:border-carbon-800 dark:bg-carbon-900">
        <div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-ink-mute dark:text-carbon-400">Detalle del contrato</p><h2 className="mt-1 truncate text-base font-semibold text-ink dark:text-white">{c.id}</h2></div>
        <StateBadge id={c.estado} />
        <span className="ml-auto text-sm text-ink-mute dark:text-carbon-400">Asesor: {c.asesorNombre}</span>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {canReview && <div className="space-y-5">
          <ContractStatePanel id={c.id} currentState={c.estado} allowedStates={allowedContractTransitions(c.estado)} />
          {c.templateVersionId && <ContractDocumentPreview contractId={c.id} canDownload canZoom={canReview} />}
          {!c.templateVersionId && <section className="panel p-5">
            <h2 className="text-sm font-semibold text-ink dark:text-white">Vista previa Word</h2>
            <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Este contrato no tiene una plantilla Word versionada asociada.</p>
          </section>}
        </div>}
        {s.role === "asesor" && c.estado === "firmado" ? <>
          <div className="space-y-5">
            {c.templateVersionId
              ? <ContractDocumentPreview contractId={c.id} canDownload />
              : <section className="panel p-5">
                <h2 className="text-sm font-semibold text-ink dark:text-white">Contrato aprobado</h2>
                <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">No hay una plantilla Word versionada asociada a este contrato para mostrar o descargar el documento.</p>
              </section>}
          </div>
          <div className="space-y-5">
            <section className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <h2 className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Contrato aprobado por Legal</h2>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">El documento está aprobado y listo para impresión. Los datos quedaron bloqueados.</p>
            </section>
            <ContractDetailsSummary contract={c} title="Información aprobada" subtitle="Datos finales del contrato aprobado por Legal." emphasizeInternalData={isStaff(s)} />
          </div>
        </> : s.role === "asesor" && c.estado === "observado" ? <div>
          <ContractDetailsSummary contract={c} emphasizeInternalData={isStaff(s)} />
        </div> : staff ? <div>
          <ContractDetailsSummary contract={c} emphasizeInternalData={isStaff(s)} />
        </div> : <>
          <div><ContractDetailsSummary contract={c} emphasizeInternalData={isStaff(s)} /></div>
          <div><ContractEvidenceGallery contractId={c.id} evidencias={c.evidencias ?? []} /></div>
        </>}
        {s.role === "asesor" && <div className="xl:col-span-2">
          {s.role === "asesor" && c.estado === "anulado" && <section className="panel p-5">
            <h2 className="text-sm font-semibold text-ink dark:text-white">Contrato anulado</h2>
            <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Este contrato es de solo lectura y no admite más cambios.</p>
          </section>}
        </div>}
      </div>
      {staff && <ContractEvidenceGallery contractId={c.id} evidencias={c.evidencias ?? []} />}
      {s.role === "asesor" && c.estado === "firmado" && c.evidencias?.length ? <ContractEvidenceGallery contractId={c.id} evidencias={c.evidencias ?? []} /> : null}
      {c.estado === "firmado" && s.role === "asesor" && <div id="respaldo-firmado" className="scroll-mt-24"><SignedContractEvidenceUploader contractId={c.id} existingCount={c.evidenciasFirmadas?.length ?? 0} locked={isSignedEvidenceSubmissionLocked(c)} replacementCount={c.signedEvidenceStatus === "reupload-requested" ? Math.max(c.signedEvidenceReplacementsPending ?? 1, 1) : 0} /></div>}
      {c.estado === "firmado" && c.evidenciasFirmadas?.length ? <ContractEvidenceGallery contractId={c.id} evidencias={c.evidenciasFirmadas ?? []} title="Fotografías del contrato firmado" showUploadDetails canRequestReplacement={s.role === "admin" || s.role === "legal"} /> : null}
      {s.role === "asesor" && c.estado === "observado" && <ContractForm contract={c} currencyCatalog={currencyCatalog} formOptions={formOptions} canManageState={false} evidenceSessionId={crypto.randomUUID()} />}
      {s.role === "asesor" && c.estado !== "firmado" && c.templateVersionId && <ContractDocumentPreview contractId={c.id} canDownload={false} />}
      {s.role === "asesor" && !c.templateVersionId && <section className="panel p-5">
        <h2 className="text-sm font-semibold text-ink dark:text-white">Vista previa Word</h2>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Este contrato fue creado antes de asignar una plantilla Word versionada. Los contratos nuevos de los modelos de exclusividad guardarán su versión de plantilla.</p>
      </section>}
      <section className="mt-5 rounded-xl border border-stone-200 p-4 dark:border-carbon-700">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Historial de envío y revisión</h3>
            <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Fechas y horas en la zona horaria de Bolivia.</p>
          </div>
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-ink-mute dark:bg-carbon-800 dark:text-carbon-300">
            {timeline.length} {timeline.length === 1 ? "registro" : "registros"}
          </span>
        </div>
        <ol className="mt-4 space-y-0">
          {timeline.map((entry, index) => {
            const transition = entry.changes.find((change) => /^Cambió estado de .+ a .+$/i.test(change));
            const status = transition?.match(/ a (.+)$/i)?.[1]?.trim().toLocaleLowerCase("es");
            const { isInitial, isReminder } = entry;
            const visibleStatus = status === "firmado" ? "aprobado" : status;
            const title = isInitial
              ? "Contrato enviado a revisión"
              : status
                ? `Contrato ${visibleStatus}`
                : entry.changes[0] ?? "Contrato actualizado";
            const badge = isReminder ? "Notificación" : isInitial ? "Enviado" : visibleStatus ? visibleStatus[0].toLocaleUpperCase("es") + visibleStatus.slice(1) : "Actualización";
            const sender = senders.get(entry.by);
            const actor = isReminder
              ? `Enviado por ${sender && sender !== entry.by ? `${sender} (@${entry.by})` : entry.by}`
              : entry.by === c.asesor ? c.asesorNombre : entry.by;
            const dotStyle = status === "firmado"
              ? "bg-emerald-500"
              : status === "observado"
                ? "bg-amber-500"
                : status === "anulado"
                  ? "bg-rose-500"
                  : "bg-gold-500";
            const badgeStyle = status === "firmado"
              ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200"
              : status === "observado"
                ? "bg-orange-100 text-orange-900 dark:bg-orange-500/15 dark:text-orange-200"
                : status === "anulado"
                  ? "bg-red-100 text-red-900 dark:bg-red-500/15 dark:text-red-200"
                  : "bg-gold-100 text-gold-900 dark:bg-gold-500/15 dark:text-gold-200";
            const details = isInitial
              ? entry.changes.slice(1)
              : entry.changes.filter((change) => change !== transition && change !== entry.changes[0]);

            return (
              <li key={entry.key} className="relative flex gap-3 pb-5 last:pb-0">
                <div className="relative flex w-5 shrink-0 justify-center">
                  <span className={`relative z-10 mt-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-carbon-900 ${dotStyle}`} />
                  {index < timeline.length - 1 && <span className="absolute top-4 h-full w-px bg-stone-200 dark:bg-carbon-700" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-semibold">{title}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeStyle}`}>{badge}</span>
                  </div>
                  <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">
                    {actor} · <time dateTime={entry.at}>{formatBoliviaDateTime(entry.at)}</time>
                  </p>
                  {details.length > 0 && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-stone-50 p-3 text-xs text-ink dark:bg-carbon-800 dark:text-carbon-200">{details.join("\n")}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
  });
}
