import { notFound } from "next/navigation";
import { requireSession, isStaff, canReviewContracts, withSessionTenant } from "@/lib/auth";
import { allowedContractTransitions, getContract, isSignedEvidenceSubmissionLocked } from "@/lib/contracts";
import { ContractForm } from "@/components/contract-form";
import { StateBadge } from "@/components/badge";
import { ContractStatePanel } from "@/components/contract-state-panel";
import { ContractDocumentPreview } from "@/components/contract-document-preview";
import { ContractEvidenceGallery } from "@/components/contract-evidence-gallery";
import { SignedContractEvidenceUploader } from "@/components/signed-contract-evidence-uploader";
import { ContractDetailsSummary } from "@/components/contract-details-summary";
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

export default async function ContratoPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  return withSessionTenant(s, async () => {
  const staff = isStaff(s);
  const canReview = canReviewContracts(s);
  const { id } = await params;
  const c = await getContract(id);
  if (!c || (!isStaff(s) && c.asesor !== s.username)) notFound();
  const [formOptions, currencyCatalog] = await Promise.all([getContractFormOptions(), getCurrencyCatalog()]);
  const observations = c.observations?.length ? c.observations : c.observacion ? [{
    id: `legacy-${c.id}`,
    message: c.observacion,
    by: c.updatedBy,
    at: c.updatedAt,
  }] : [];
  return (
    <div className="mx-auto w-full max-w-none space-y-5">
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
                <h2 className="text-sm font-semibold text-ink dark:text-white">Contrato aprobado y firmado</h2>
                <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">No hay una plantilla Word versionada asociada a este contrato para mostrar o descargar el documento.</p>
              </section>}
          </div>
          <div className="space-y-5">
            <section className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <h2 className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Contrato aprobado por Legal</h2>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">El documento está firmado y listo para impresión. Los datos quedaron bloqueados.</p>
            </section>
            <ContractDetailsSummary contract={c} title="Información aprobada" subtitle="Datos finales del contrato aprobado y firmado por Legal." emphasizeInternalData={isStaff(s)} />
          </div>
        </> : staff ? <div>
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
      {c.estado === "firmado" && s.role === "asesor" && <SignedContractEvidenceUploader contractId={c.id} existingCount={c.evidenciasFirmadas?.length ?? 0} locked={isSignedEvidenceSubmissionLocked(c)} replacementCount={c.signedEvidenceStatus === "reupload-requested" ? Math.max(c.signedEvidenceReplacementsPending ?? 1, 1) : 0} />}
      {c.estado === "firmado" && c.evidenciasFirmadas?.length ? <ContractEvidenceGallery contractId={c.id} evidencias={c.evidenciasFirmadas ?? []} title="Fotografías del contrato firmado" showUploadDetails canRequestReplacement={s.role === "admin" || s.role === "legal"} /> : null}
      {s.role === "asesor" && c.estado !== "anulado" && c.estado !== "firmado" && <ContractForm contract={c} currencyCatalog={currencyCatalog} formOptions={formOptions} canManageState={false} />}
      {s.role === "asesor" && c.estado !== "firmado" && c.templateVersionId && <ContractDocumentPreview contractId={c.id} canDownload={false} />}
      {s.role === "asesor" && !c.templateVersionId && <section className="panel p-5">
        <h2 className="text-sm font-semibold text-ink dark:text-white">Vista previa Word</h2>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Este contrato fue creado antes de asignar una plantilla Word versionada. Los contratos nuevos de los modelos de exclusividad guardarán su versión de plantilla.</p>
      </section>}
      <section className="panel p-5 sm:p-6">
        <h2 className="mb-4 text-sm font-semibold text-ink dark:text-white">Historial de cambios</h2>
        <ul className="space-y-3 text-sm text-ink-soft dark:text-carbon-300">
          {[...c.history].reverse().map((h, i) => (
            <li key={i} className="whitespace-pre-wrap">
              <span className="tabular-nums text-ink-mute">{formatBoliviaDateTime(h.at)}</span> · {h.by}: {h.changes.join(", ")}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
  });
}
