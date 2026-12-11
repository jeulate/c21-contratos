import type { Contract } from "@/lib/contracts";
import { CONTRACT_TYPES, CURRENCY_NAMES, CURRENCY_SYMBOLS, type Currency, typeLabel } from "@/lib/contract-types";
import { contractExpirationDate, validityUnitLabel } from "@/lib/contract-validity";
import { formatBoliviaDateTime } from "@/lib/format-date-time";

const reviewFieldLabels: Record<string, string> = {
  cliente: "Propietario / cliente",
  clienteDoc: "Cédula de identidad",
  propiedad: "Inmueble / referencia",
  monto: "Monto",
  moneda: "Divisa",
  monedaNombre: "Divisa",
  monedaSimbolo: "Divisa",
  fecha: "Fecha y vencimiento",
  vigenciaCantidad: "Vigencia",
  vigenciaUnidad: "Vigencia",
  vigenciaEnPalabras: "Vigencia",
  comision: "Comisión",
  notas: "Notas internas",
  extras: "Datos adicionales",
  additionalOwners: "Propietarios adicionales",
};

function getReviewFieldLabel(field: string, type?: (typeof CONTRACT_TYPES)[number]) {
  if (field.startsWith("extras.")) {
    const key = field.slice("extras.".length);
    return type?.extras.find((item) => item.key === key)?.label ?? `Dato adicional (${key})`;
  }
  if (field === "extras") return "Datos adicionales (el historial anterior no precisa el campo)";
  if (field.startsWith("additionalOwners.")) {
    const [, index, key] = field.split(".");
    const labels: Record<string, string> = { fullName: "Nombre", identityNumber: "Cédula", identityIssuedIn: "Expedición", address: "Domicilio" };
    return `Propietario ${Number(index) + 3}: ${labels[key] ?? key}`;
  }
  if (field === "additionalOwners") return "Propietarios adicionales (el historial anterior no precisa el campo)";
  return reviewFieldLabels[field] ?? field;
}

function getReviewCorrections(contract: Contract) {
  if (contract.estado !== "revision") return [];

  const history = contract.history ?? [];
  const resubmissionIndexes = history.flatMap((entry, index) =>
    entry.changes.includes("Cambió estado de observado a revision") ? [index] : [],
  );
  let previousResubmissionIndex = -1;

  return resubmissionIndexes.map((resubmissionIndex) => {
    const observedIndex = history.findLastIndex((entry, index) =>
      index > previousResubmissionIndex
      && index < resubmissionIndex
      && entry.changes.includes("Cambió estado de revision a observado"),
    );
    const previousTransitionIndex = observedIndex >= 0 ? observedIndex : history.findLastIndex((entry, index) =>
      index > previousResubmissionIndex
      && index < resubmissionIndex
      && entry.changes.some((change) => change.startsWith("Cambió estado de ")),
    );
    const fields = [...new Set(history
      .slice(previousTransitionIndex + 1, resubmissionIndex)
      .flatMap((entry) => entry.changes
        .filter((change) => change.startsWith("Editó "))
        .map((change) => change.slice("Editó ".length))))];

    previousResubmissionIndex = resubmissionIndex;
    return { at: history[resubmissionIndex].at, fields };
  });
}

function formatCommission(contract: Contract) {
  const percentage = contract.comision.toLocaleString("es-BO");
  if (contract.tipo === "exclusiva-alquiler") {
    return contract.comision === 100 ? "1 canon mensual" : `${percentage}% del canon mensual`;
  }
  return `${percentage}%`;
}

function Detail({ label, value, updated = false, emphasized = false }: { label: string; value: string; updated?: boolean; emphasized?: boolean }) {
  if (!value.trim() && !updated) return null;
  const highlighted = updated || emphasized;
  return (
    <div className={`min-w-0 rounded-lg border px-3 py-2.5 ${highlighted ? "border-amber-400 bg-amber-50 shadow-sm dark:border-gold-400/70 dark:bg-gold-500/10" : "border-transparent bg-stone-50 dark:bg-carbon-950/60"}`}>
      <dt className="flex flex-wrap items-center gap-1.5 text-xs text-ink-mute dark:text-carbon-400">
        <span>{label}</span>
        {updated && <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950 dark:bg-gold-500/20 dark:text-gold-100">Actualizado</span>}
      </dt>
      <dd className={`mt-1 whitespace-pre-wrap break-words text-sm font-medium ${highlighted ? "text-amber-950 dark:text-amber-100" : "text-ink dark:text-carbon-100"}`}>{value.trim() || <span className="italic opacity-75">Valor eliminado</span>}</dd>
    </div>
  );
}

export function ContractDetailsSummary({ contract, title = "Información enviada para revisión", subtitle, emphasizeInternalData = false }: { contract: Contract; title?: string; subtitle?: string; emphasizeInternalData?: boolean }) {
  const type = CONTRACT_TYPES.find((item) => item.id === contract.tipo);
  const currency = contract.moneda as Currency;
  const extras = contract.extras ?? {};
  const groups = [...new Set((type?.extras ?? []).map((field) => field.section ?? "Datos adicionales"))];
  const expirationDate = contractExpirationDate(contract.fecha, contract.vigenciaCantidad, contract.vigenciaUnidad);
  const expirationLabel = expirationDate
    ? new Date(`${expirationDate}T12:00:00Z`).toLocaleDateString("es-BO", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })
    : "Sin vigencia registrada";
  const reviewCorrections = getReviewCorrections(contract);
  const updatedFields = new Set(reviewCorrections.flatMap((correction) => correction.fields));
  const updatedExtraFields = new Set([...updatedFields].filter((field) => field.startsWith("extras.")).map((field) => field.slice("extras.".length)));
  const updatedLabels = [...new Set([...updatedFields].map((field) => getReviewFieldLabel(field, type)))];
  const isAmountUpdated = updatedFields.has("monto") || updatedFields.has("moneda") || updatedFields.has("monedaNombre") || updatedFields.has("monedaSimbolo");
  const isValidityUpdated = updatedFields.has("fecha") || updatedFields.has("vigenciaCantidad") || updatedFields.has("vigenciaUnidad") || updatedFields.has("vigenciaEnPalabras");
  const validityLabel = contract.vigenciaCantidad && contract.vigenciaUnidad ? `${contract.vigenciaCantidad} ${validityUnitLabel(contract.vigenciaCantidad, contract.vigenciaUnidad)} · ${contract.vigenciaEnPalabras || ""}` : "Sin vigencia registrada";
  const isNotesEmphasized = updatedFields.has("notas") || (emphasizeInternalData && !reviewCorrections.length);

  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="text-sm font-semibold text-ink dark:text-white">{title}</h2>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{subtitle ?? "Datos registrados por el asesor"}</p>
      </div>

      {reviewCorrections.length > 0 && <div role="status" aria-live="polite" className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 shadow-sm dark:border-gold-400/70 dark:bg-gold-500/10">
        <p className="text-sm font-semibold text-amber-950 dark:text-gold-100">Correcciones recibidas · {reviewCorrections.length} reenvío{reviewCorrections.length === 1 ? "" : "s"} del asesor</p>
        <p className="mt-1 text-sm text-amber-900 dark:text-carbon-200">Se muestran los campos modificados en cada ciclo de observación. Legal, Administración y el administrador pueden verificar las correcciones antes de revisar el contrato.</p>
        <ol className="mt-2 list-inside list-decimal space-y-1 text-xs text-amber-950 dark:text-gold-100">
          {reviewCorrections.map((correction, index) => {
            const labels = [...new Set(correction.fields.map((field) => getReviewFieldLabel(field, type)))];
            return <li key={`${correction.at}-${index}`}><span className="font-semibold">{formatBoliviaDateTime(correction.at)}</span>{labels.length > 0 ? ` · ${labels.join(", ")}` : " · El historial no identifica campos editados"}</li>;
          })}
        </ol>
        {updatedLabels.length > 0 && <p className="mt-2 text-xs font-medium text-amber-900 dark:text-gold-200">Campos corregidos en el proceso: {updatedLabels.join(", ")}</p>}
      </div>}

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute dark:text-carbon-400">Datos generales</h3>
        <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <Detail label="Propietario / cliente" value={contract.cliente} updated={updatedFields.has("cliente")} />
          <Detail label="Tipo de contrato" value={typeLabel(contract.tipo)} emphasized={emphasizeInternalData} />
          <Detail label="Cédula de identidad" value={contract.clienteDoc || ""} updated={updatedFields.has("clienteDoc")} />
          <Detail label="Inmueble / referencia" value={contract.propiedad} updated={updatedFields.has("propiedad")} />
          <Detail label="Monto" value={`${currency} · ${contract.monedaSimbolo ?? CURRENCY_SYMBOLS[currency] ?? currency} ${contract.monto.toLocaleString("es-BO")}`} updated={isAmountUpdated} />
          <Detail label="Divisa" value={contract.monedaNombre ?? CURRENCY_NAMES[currency] ?? currency} updated={isAmountUpdated} />
          <Detail label="Fecha del contrato" value={contract.fecha} updated={updatedFields.has("fecha")} />
          <Detail label="Asesor" value={contract.asesorNombre} />
          <Detail label="Comisión" value={formatCommission(contract)} updated={updatedFields.has("comision")} />
        </dl>
      </div>

      <div>
        <h3 className={`mb-2 text-xs font-semibold uppercase tracking-wide ${emphasizeInternalData ? "text-amber-900 dark:text-gold-200" : "text-ink-mute dark:text-carbon-400"}`}>Vigencia del contrato</h3>
        <dl className="grid gap-2 sm:grid-cols-2">
          <Detail label="Vigencia" value={validityLabel} updated={updatedFields.has("vigenciaCantidad") || updatedFields.has("vigenciaUnidad") || updatedFields.has("vigenciaEnPalabras")} emphasized={emphasizeInternalData} />
          <Detail label="Vencimiento calculado" value={expirationLabel} updated={isValidityUpdated} emphasized={emphasizeInternalData} />
        </dl>
      </div>

      {groups.map((group) => {
        const fields = (type?.extras ?? []).filter((field) => (field.section ?? "Datos adicionales") === group);
        const populated = fields.filter((field) => extras[field.key]?.trim() || updatedExtraFields.has(field.key));
        if (!populated.length) return null;
        return (
          <div key={group}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute dark:text-carbon-400">{group}</h3>
            <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {populated.map((field) => {
                const unit = field.unit === "currency" ? currency : field.unit;
                return <Detail key={field.key} label={unit ? `${field.label} (${unit})` : field.label} value={extras[field.key]} updated={updatedExtraFields.has(field.key)} />;
              })}
            </dl>
          </div>
        );
      })}

      {contract.additionalOwners?.length ? <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute dark:text-carbon-400">Propietarios adicionales</h3>
        <div className="space-y-3">
          {contract.additionalOwners.map((owner, index) => <div key={`${owner.identityNumber}-${index}`} className="rounded-xl border border-stone-200 p-3 dark:border-carbon-800">
            <p className="mb-2 text-xs font-semibold text-ink dark:text-carbon-200">Propietario {index + 3}</p>
            <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <Detail label="Nombre completo" value={owner.fullName} updated={updatedFields.has(`additionalOwners.${index}.fullName`)} />
              <Detail label="Cédula de identidad" value={owner.identityNumber} updated={updatedFields.has(`additionalOwners.${index}.identityNumber`)} />
              <Detail label="Lugar de expedición" value={owner.identityIssuedIn} updated={updatedFields.has(`additionalOwners.${index}.identityIssuedIn`)} />
              <Detail label="Domicilio" value={owner.address} updated={updatedFields.has(`additionalOwners.${index}.address`)} />
            </dl>
          </div>)}
        </div>
      </div> : null}

      {(contract.notas.trim() || updatedFields.has("notas")) && <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-mute dark:text-carbon-400">Notas internas</h3>
        <p className={`whitespace-pre-wrap rounded-lg border px-3 py-2.5 text-sm ${isNotesEmphasized ? "border-amber-300 bg-amber-50 font-medium text-amber-950 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-100" : "border-transparent bg-stone-50 text-ink-soft dark:bg-carbon-950/60 dark:text-carbon-200"}`}>{contract.notas}{updatedFields.has("notas") && <span className="ml-2 inline-flex rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950 dark:bg-gold-500/20 dark:text-gold-100">Actualizado</span>}</p>
      </div>}
    </section>
  );
}
