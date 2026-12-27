"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useFormState } from "react-dom";
import { saveContract, FormState } from "@/app/actions";
import { amountInWords } from "@/lib/amount-in-words";
import { validityInWords, type ContractValidityUnit } from "@/lib/contract-validity";
import { CONTRACT_TYPES, CURRENCY_NAMES, CURRENCY_SYMBOLS, isTemplateBasedContract, STATES, type ContractType, type Currency } from "@/lib/contract-types";
import type { CurrencyDefinition } from "@/lib/contract-currencies";
import type { AdditionalContractOwner, Contract } from "@/lib/contracts";
import { initialAdvisorDocumentType } from "@/lib/advisor-documents";
import type { AdvisorProfile } from "@/lib/users";
import { MAX_CONTRACT_EVIDENCE_IMAGES, MIN_CONTRACT_EVIDENCE_FILES } from "@/lib/contract-evidence-constants";
import { DEFAULT_COUNTRY_CALLING_CODES, DEFAULT_IDENTITY_CITIES, DEFAULT_PROPERTY_TYPES, DEFAULT_VALIDITY_UNITS, type ContractFormOptions } from "@/lib/contract-form-option-defaults";
import { SubmitButton } from "./submit-button";
import { ContractEvidenceUploader } from "./contract-evidence-uploader";
import { CorporateSelect } from "./corporate-select";
import { ContractAmountInput } from "./contract-amount-input";
import { ContractPhoneInput } from "./contract-phone-input";
import { initialOwnerDocumentType } from "@/lib/owner-documents";
import { OwnerDocumentField } from "./owner-document-field";

const textOnlyPattern = String.raw`[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]*`;
const phonePattern = String.raw`\+?[0-9][0-9\s\x28\x29.\x2d]{5,19}`;
const identityNumberPattern = String.raw`[0-9]{4,12}(?:-(?=[A-Za-z0-9]{2,3}$)(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{2,3})?`;
const PROPERTY_ADDRESS_CONTRACT_TYPES = new Set(["exclusiva-venta", "exclusiva-alquiler", "exclusiva-anticretico"]);
type FieldValidation = { status: "error" | "success"; message?: string };

function validationMessage(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, label: string) {
  if (field.validity.valueMissing) return `Completa ${label.toLowerCase()}.`;
  if (field instanceof HTMLInputElement && field.type === "email") return "Ingresa un correo electrónico válido, por ejemplo nombre@correo.com.";
  if (field instanceof HTMLInputElement && field.type === "tel") return "Ingresa un WhatsApp válido con al menos 6 dígitos.";
  if (field.validity.patternMismatch) return field.title || `Revisa el formato de ${label.toLowerCase()}.`;
  if (field instanceof HTMLInputElement && field.validity.rangeUnderflow) return `El valor debe ser igual o mayor a ${field.min}.`;
  if (field instanceof HTMLInputElement && field.validity.rangeOverflow) return `El valor debe ser igual o menor a ${field.max}.`;
  if (field.validity.stepMismatch) return "Ingresa un número con el formato permitido.";
  return field.validationMessage || `Revisa el valor de ${label.toLowerCase()}.`;
}

function SectionIcon({ type }: { type: "contract" | "owner" | "property" | "amount" | "advisor" | "group" | "details" }) {
  return <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-100 text-gold-700 dark:bg-carbon-800 dark:text-gold-300" aria-hidden="true">
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {type === "contract" && <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v5h5M10 13h5M10 17h5" /></>}
      {type === "owner" && <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0M18 5a3 3 0 0 1 0 6M20 14a5 5 0 0 1 2 4" /></>}
      {type === "property" && <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z" /></>}
      {type === "amount" && <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M8 15h3" /></>}
      {type === "advisor" && <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0M18 4h3v4" /></>}
      {type === "group" && <><circle cx="9" cy="8" r="3" /><path d="M3 19a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5" /></>}
      {type === "details" && <><path d="M4 5h16v14H4zM8 9h8M8 13h8M8 17h4" /></>}
    </svg>
  </span>;
}

export function ContractForm({ contract, advisorProfile, profileSectionTitle = "Datos del asesor", currencyByType, currencyCatalog = [], canChangeCurrency = false, formOptions, canManageState = true, evidenceSessionId, availableContractTypes }: { contract?: Contract; advisorProfile?: AdvisorProfile; profileSectionTitle?: string; currencyByType?: Record<string, Currency>; currencyCatalog?: CurrencyDefinition[]; canChangeCurrency?: boolean; formOptions?: ContractFormOptions; canManageState?: boolean; evidenceSessionId?: string; availableContractTypes?: ContractType[] }) {
  const typeOptions = availableContractTypes ?? CONTRACT_TYPES;
  const [tipo, setTipo] = useState(contract?.tipo ?? typeOptions[0]?.id ?? CONTRACT_TYPES[0].id);
  const [propertyReference, setPropertyReference] = useState(contract?.propiedad ?? "");
  const [propertyAddress, setPropertyAddress] = useState(() => {
    const savedAddress = contract?.extras.propertyAddress;
    return typeof savedAddress === "string" && savedAddress.trim() ? savedAddress : contract?.propiedad ?? "";
  });
  const [selectedCurrencyCode, setSelectedCurrencyCode] = useState(contract?.moneda ?? currencyByType?.[contract?.tipo ?? CONTRACT_TYPES[0].id] ?? "BOB");
  const [monto, setMonto] = useState(contract ? String(contract.monto) : "");
  const [vigenciaCantidad, setVigenciaCantidad] = useState(contract?.vigenciaCantidad ? String(contract.vigenciaCantidad) : "");
  const [vigenciaUnidad, setVigenciaUnidad] = useState<ContractValidityUnit>(contract?.vigenciaUnidad ?? formOptions?.validityUnits[0] ?? DEFAULT_VALIDITY_UNITS[0]);
  const [evidenceIds, setEvidenceIds] = useState<string[]>([]);
  const [retainedEvidenceIds, setRetainedEvidenceIds] = useState<string[]>(contract?.evidencias?.map((evidence) => evidence.id) ?? []);
  const [owner1Type, setOwner1Type] = useState(() => initialOwnerDocumentType(contract?.extras.owner1DocumentType, contract?.clienteDoc));
  const [owner2Type, setOwner2Type] = useState(() => initialOwnerDocumentType(contract?.extras.owner2DocumentType, contract?.extras.owner2IdentityNumber));
  const [owner2Name, setOwner2Name] = useState(contract?.extras.owner2Name ?? "");
  const [additionalOwners, setAdditionalOwners] = useState<AdditionalContractOwner[]>(() => (contract?.additionalOwners ?? []).map((owner) => ({ ...owner, documentType: initialOwnerDocumentType(owner.documentType, owner.identityNumber) })));
  const [evidenceUploading, setEvidenceUploading] = useState(false);
  const [fieldValidation, setFieldValidation] = useState<Record<string, FieldValidation>>({});
  const onEvidenceChange = useCallback((ids: string[], uploading: boolean) => {
    setEvidenceIds(ids);
    setEvidenceUploading(uploading);
  }, []);
  const [state, action] = useFormState<FormState, FormData>(saveContract.bind(null, contract?.id ?? null), {});
  useEffect(() => {
    if (!contract) setSelectedCurrencyCode(currencyByType?.[tipo] ?? "BOB");
  }, [contract, currencyByType, tipo]);
  const contractType = CONTRACT_TYPES.find((item) => item.id === tipo);
  const extras = contractType?.extras ?? [];
  const templateBased = isTemplateBasedContract(tipo);
  const selectedCurrency = selectedCurrencyCode as Currency;
  const selectedCurrencyDefinition = currencyCatalog.find((item) => item.code === selectedCurrency);
  const currencyName = contract?.monedaNombre ?? selectedCurrencyDefinition?.name ?? CURRENCY_NAMES[selectedCurrency] ?? selectedCurrency;
  const currencySingular = contract?.monedaSingular ?? selectedCurrencyDefinition?.singularName;
  const currencySymbol = contract?.monedaSimbolo ?? selectedCurrencyDefinition?.symbol ?? CURRENCY_SYMBOLS[selectedCurrency] ?? selectedCurrency;
  const activeCurrencyOptions = currencyCatalog.filter((item) => item.enabled && item.bobPerUnit !== null);
  const selectedProfile = contract?.asesorProfileSnapshot ?? advisorProfile;
  const propertyTypes = formOptions?.propertyTypes ?? [...DEFAULT_PROPERTY_TYPES];
  const identityCities = formOptions?.identityCities ?? [...DEFAULT_IDENTITY_CITIES];
  const validityUnits = formOptions?.validityUnits ?? [...DEFAULT_VALIDITY_UNITS];
  const countryCallingCodes = formOptions?.countryCallingCodes ?? DEFAULT_COUNTRY_CALLING_CODES;
  const today = new Date().toISOString().slice(0, 10);
  const sections = [...new Set(extras.map((field) => field.section ?? "Datos adicionales"))];
  const amountLabel = tipo === "exclusiva-alquiler" ? "Canon de arrendamiento mensual" : tipo === "exclusiva-anticretico" ? "Monto referencial de anticrético" : tipo === "exclusiva-rural" ? "Precio total referencial" : "Precio referencial de venta";
  const amountWords = amountInWords(monto, selectedCurrency, currencySingular, currencyName);
  const validityWords = validityInWords(Number(vigenciaCantidad), vigenciaUnidad);
  const firstValidationError = Object.values(fieldValidation).find((item) => item.status === "error");

  const validationClass = (id: string) => {
    const status = fieldValidation[id]?.status;
    if (status === "error") return "border-red-500 focus:border-red-600 focus:ring-red-500/25 dark:border-red-400 dark:focus:border-red-300 dark:focus:ring-red-400/25";
    if (status === "success") return "border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/25 dark:border-emerald-400 dark:focus:border-emerald-300 dark:focus:ring-emerald-400/25";
    return "";
  };

  const updateFieldValidation = (field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
    if (!field.id || field.disabled || (field instanceof HTMLInputElement && (field.type === "hidden" || field.readOnly))) return;
    const label = field.labels?.[0]?.textContent?.replace("(opcional)", "").trim() || field.name || field.id;
    const optionalEmpty = !field.required && !field.value.trim();
    setFieldValidation((current) => {
      const next = { ...current };
      if (optionalEmpty) delete next[field.id];
      else if (field.validity.valid) next[field.id] = { status: "success" };
      else next[field.id] = { status: "error", message: validationMessage(field, label) };
      return next;
    });
  };

  const fieldFeedback = (id: string, successText?: string) => {
    const validation = fieldValidation[id];
    if (validation?.status === "error") return <p id={`${id}Feedback`} className="mt-1 text-xs text-red-700 dark:text-red-300">{validation.message}</p>;
    if (validation?.status === "success" && successText) return <p id={`${id}Feedback`} className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">{successText}</p>;
    return null;
  };

  return (
    <form
      action={action}
      onBlurCapture={(event) => {
        const field = event.target;
        if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
        updateFieldValidation(field);
      }}
      onChangeCapture={(event) => {
        const field = event.target;
        if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
        if (field.id && fieldValidation[field.id]) updateFieldValidation(field);
      }}
      className="panel grid w-full gap-5 p-5 sm:p-6 lg:grid-cols-2"
    >
      <input type="hidden" name="additionalOwnersJson" value={JSON.stringify(templateBased ? additionalOwners : [])} />
      {firstValidationError?.message && <p role="alert" aria-live="polite" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200 lg:col-span-2">Revisa los campos resaltados antes de continuar. {firstValidationError.message}</p>}
      <section className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 dark:border-carbon-800 dark:bg-carbon-950/40">
        <div className="mb-4 flex items-center gap-3">
          <SectionIcon type="contract" />
          <div><h2 className="text-sm font-semibold text-ink dark:text-white">Identificación del contrato</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Selecciona el modelo y registra la fecha del documento.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="tipo">Tipo de contrato</label>
            <CorporateSelect id="tipo" name="tipo" value={tipo} options={typeOptions.map((item) => ({ value: item.id, label: item.label }))} onValueChange={(value) => {
              if (PROPERTY_ADDRESS_CONTRACT_TYPES.has(value) && !PROPERTY_ADDRESS_CONTRACT_TYPES.has(tipo)) setPropertyAddress(propertyReference);
              setTipo(value);
            }} required />
          </div>
          <div>
            <label className="label" htmlFor="fecha">Fecha del contrato</label>
            <input id="fecha" name="fecha" type="date" defaultValue={contract?.fecha ?? today} className={`input ${validationClass("fecha")}`} aria-invalid={fieldValidation.fecha?.status === "error"} aria-describedby={fieldValidation.fecha ? "fechaFeedback" : undefined} required />
            {fieldFeedback("fecha")}
          </div>
          {canManageState ? <div>
            <label className="label" htmlFor="estado">Estado</label>
            <CorporateSelect id="estado" name="estado" defaultValue={contract?.estado ?? "borrador"} options={STATES.map((item) => ({ value: item.id, label: item.label }))} required />
          </div> : <input type="hidden" name="estado" value={contract?.estado ?? "revision"} />}
        </div>
      </section>

      {!templateBased && <section className="rounded-xl border border-stone-200 p-4 dark:border-carbon-800">
        <div className="mb-4 flex items-center gap-3"><SectionIcon type="owner" /><div>
          <h2 className="text-sm font-semibold text-ink dark:text-white">Cliente o propietario principal</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Ingresa los datos de identificación que aparecerán en el contrato.</p>
        </div></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cliente">{templateBased ? "Nombre completo del propietario/a" : "Cliente"}</label>
            <input id="cliente" name="cliente" defaultValue={contract?.cliente} className={`input ${validationClass("cliente")}`} placeholder="Ej.: María Alejandra Cabrera Ávila" aria-invalid={fieldValidation.cliente?.status === "error"} aria-describedby={fieldValidation.cliente ? "clienteFeedback" : undefined} required pattern={templateBased ? textOnlyPattern : undefined} title={templateBased ? "Ingresa un nombre usando letras, espacios, apóstrofes, puntos o guiones." : undefined} />
            {fieldFeedback("cliente")}
          </div>
          <OwnerDocumentField id="clienteDoc" name="clienteDoc" typeName="owner1DocumentType"
            initialType={contract?.extras.owner1DocumentType} initialNumber={contract?.clienteDoc} selectedType={owner1Type} onTypeChange={(value) => setOwner1Type(initialOwnerDocumentType(value))}
            className={validationClass("clienteDoc")} invalid={fieldValidation.clienteDoc?.status === "error"}
            feedback={fieldFeedback("clienteDoc")} required={false} />
        </div>
      </section>}

      <section className="rounded-xl border border-stone-200 p-4 dark:border-carbon-800">
        <div className="mb-4 flex items-center gap-3"><SectionIcon type="property" /><div>
          <h2 className="text-sm font-semibold text-ink dark:text-white">Inmueble</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Registra una dirección o referencia que permita identificar la propiedad.</p>
        </div></div>
        <div>
          <label className="label" htmlFor="propiedad">{tipo === "exclusiva-rural" ? "Referencia / ubicación de la propiedad" : "Dirección o referencia del inmueble"}</label>
          <input id="propiedad" name="propiedad" value={propertyReference} onChange={(event) => {
            const value = event.currentTarget.value;
            setPropertyReference(value);
            if (PROPERTY_ADDRESS_CONTRACT_TYPES.has(tipo)) setPropertyAddress(value);
          }} className={`input ${validationClass("propiedad")}`} placeholder="Ej.: Av. Beni, 4.º anillo, edificio Los Álamos" aria-invalid={fieldValidation.propiedad?.status === "error"} aria-describedby={fieldValidation.propiedad ? "propiedadFeedback" : undefined} required />
          {fieldFeedback("propiedad")}
        </div>
      </section>

      <section className="rounded-xl border border-gold-200 bg-gold-50/40 p-4 dark:border-carbon-700 dark:bg-carbon-950/40">
        <div className="mb-4 flex items-center gap-3"><SectionIcon type="amount" /><div>
          <h2 className="text-sm font-semibold text-ink dark:text-white">Monto y condiciones</h2>
            <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{canChangeCurrency ? "Selecciona la divisa que corresponde al contrato. El monto en palabras se completa desde el importe numérico." : "La divisa la define el administrador. El monto en palabras se completa desde el importe numérico."}</p>
        </div></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-2 sm:gap-3">
              <div className="min-w-0">
                <label className="label whitespace-nowrap" htmlFor="moneda">Divisa del contrato</label>
                {canChangeCurrency && !contract ? <CorporateSelect
                  id="moneda"
                  name="moneda"
                  value={selectedCurrency}
                  onValueChange={setSelectedCurrencyCode}
                  options={activeCurrencyOptions.map((item) => ({ value: item.code, label: `${item.code} · ${item.name} (${item.symbol})` }))}
                  triggerClassName="h-11 min-h-11"
                  required
                /> : <>
                  <input type="hidden" name="moneda" value={selectedCurrency} />
                  <div id="moneda" className="input flex h-11 min-w-0 items-center" aria-label={`Divisa ${selectedCurrency}`} title={`${selectedCurrency} · ${currencyName} (${currencySymbol})`}>
                    <span className="truncate text-sm font-semibold">{selectedCurrency} · {currencySymbol}</span>
                  </div>
                </>}
              </div>
              <div className="min-w-0">
                <label className="label truncate whitespace-nowrap" htmlFor="monto" title={templateBased ? amountLabel : "Monto"}>{templateBased ? amountLabel : "Monto"}</label>
                <ContractAmountInput value={monto} onChange={setMonto}
                  className={`input h-11 min-w-0 ${validationClass("monto")}`}
                  invalid={fieldValidation.monto?.status === "error"}
                  describedBy={fieldValidation.monto ? "montoFeedback" : undefined} />
                {fieldFeedback("monto")}
              </div>
            </div>
          <div>
            <label className="label" htmlFor="vigenciaCantidad">Vigencia del contrato</label>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(130px,0.8fr)] gap-2">
              <input id="vigenciaCantidad" name="vigenciaCantidad" type="number" min="1" max="36500" step="1" inputMode="numeric" value={vigenciaCantidad} onChange={(event) => setVigenciaCantidad(event.target.value)} className={`input ${validationClass("vigenciaCantidad")}`} placeholder="Ej.: 4" aria-invalid={fieldValidation.vigenciaCantidad?.status === "error"} aria-describedby={fieldValidation.vigenciaCantidad ? "vigenciaCantidadFeedback" : "vigenciaCantidadHelp"} required />
              <CorporateSelect id="vigenciaUnidad" name="vigenciaUnidad" value={vigenciaUnidad} onValueChange={(value) => setVigenciaUnidad(value as ContractValidityUnit)} options={[...new Set([...validityUnits, ...(contract?.vigenciaUnidad ? [contract.vigenciaUnidad] : [])])].map((unit) => ({ value: unit, label: unit === "dias" ? "Días" : unit === "meses" ? "Meses" : "Años" }))} required />
            </div>
            {fieldFeedback("vigenciaCantidad")}
            <p id="vigenciaCantidadHelp" className="mt-1 text-xs text-ink-mute dark:text-carbon-400">La fecha de vencimiento se calcula desde la fecha del contrato.</p>
          </div>
          <div>
            <label className="label" htmlFor="vigenciaEnPalabras">Vigencia en palabras</label>
            <input id="vigenciaEnPalabras" value={validityWords} readOnly className="input bg-stone-50 uppercase dark:bg-carbon-950" placeholder="Se completa desde la vigencia numérica" aria-describedby="vigenciaWordsHelp" />
            <p id="vigenciaWordsHelp" className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Se actualiza automáticamente al cambiar la vigencia.</p>
          </div>
          </div>
          {!templateBased && <div>
            <label className="label" htmlFor="comision">Comisión (%)</label>
            <input id="comision" name="comision" type="number" step="0.01" min="0" max="100" defaultValue={contract?.comision ?? 3} className={`input ${validationClass("comision")}`} placeholder="Ej.: 3" aria-invalid={fieldValidation.comision?.status === "error"} aria-describedby={fieldValidation.comision ? "comisionFeedback" : undefined} />
            {fieldFeedback("comision")}
          </div>}
          {templateBased && <input type="hidden" name="comision" value="0" />}
        </div>
      </section>

      {templateBased && selectedProfile && <section className="rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-carbon-700 dark:bg-carbon-950/50">
        <div className="mb-2 flex items-center gap-3"><SectionIcon type="advisor" /><h2 className="text-sm font-semibold text-ink dark:text-white">{profileSectionTitle}</h2></div>
        <p className="mt-1 text-sm text-ink-soft dark:text-carbon-300">Se incorporan desde tu perfil: {selectedProfile.fullName} · {initialAdvisorDocumentType(selectedProfile.identityDocumentType, selectedProfile.identityNumber)} {selectedProfile.identityNumber} · {selectedProfile.mobile} · {selectedProfile.email}</p>
      </section>}

      {sections.map((section) => {
        const ownerSection = templateBased && (section === "Propietario principal" || section === "Propietario");
        const ownerGroupSection = section === "Segundo propietario (opcional)";
        const sectionTitle = ownerSection ? "Propietario principal" : section;
        const sectionIcon = ownerSection ? "owner" : ownerGroupSection ? "group" : "details";
        return (
        <fieldset key={`${tipo}-${section}`} className="rounded-xl border border-stone-200 bg-white/40 p-4 dark:border-carbon-800 dark:bg-carbon-950/30">
          <legend className="px-1 text-sm font-semibold text-ink dark:text-white">{sectionTitle}</legend>
          <div className="mb-3 flex items-center gap-3"><SectionIcon type={sectionIcon} /><div>
            <h2 className="text-sm font-semibold text-ink dark:text-white">{sectionTitle}</h2>
            {ownerSection && <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Identificación, domicilio y medios de contacto del propietario.</p>}
          </div></div>
          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            {ownerSection && <>
              <div>
                <label className="label" htmlFor="cliente">Nombre completo del propietario/a</label>
                <input id="cliente" name="cliente" defaultValue={contract?.cliente} className={`input ${validationClass("cliente")}`} placeholder="Ej.: María Alejandra Cabrera Ávila" aria-invalid={fieldValidation.cliente?.status === "error"} aria-describedby={fieldValidation.cliente ? "clienteFeedback" : undefined} required pattern={textOnlyPattern} maxLength={160} title="Ingresa un nombre usando letras, espacios, apóstrofes, puntos o guiones." />
                {fieldFeedback("cliente")}
              </div>
              <OwnerDocumentField id="clienteDoc" name="clienteDoc" typeName="owner1DocumentType"
                initialType={contract?.extras.owner1DocumentType} initialNumber={contract?.clienteDoc} selectedType={owner1Type} onTypeChange={(value) => setOwner1Type(initialOwnerDocumentType(value))}
                className={validationClass("clienteDoc")} invalid={fieldValidation.clienteDoc?.status === "error"}
                feedback={fieldFeedback("clienteDoc")} />
            </>}
            {extras.filter((field) => (field.section ?? "Datos adicionales") === section).map((field) => {
              const fieldId = `x_${field.key}`;
              const unit = field.unit === "currency" ? selectedCurrency : field.unit;
              const fieldLabel = field.key === "amountInWords" ? `Monto en palabras (${selectedCurrency})` : unit ? `${field.label} (${unit})` : field.label;
              const isAmountInWords = field.key === "amountInWords";
              const defaultValue = contract?.tipo === tipo ? contract.extras[field.key] : "";
              if (field.key === "owner2IdentityNumber") {
                return <div key={`${tipo}-${field.key}`} className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                  <OwnerDocumentField id={fieldId} name={fieldId} typeName="owner2DocumentType"
                    initialType={contract?.extras.owner2DocumentType} initialNumber={defaultValue} selectedType={owner2Type} onTypeChange={(value) => setOwner2Type(initialOwnerDocumentType(value))}
                    className={validationClass(fieldId)} invalid={fieldValidation[fieldId]?.status === "error"}
                    feedback={fieldFeedback(fieldId)} required={false} />
                </div>;
              }
              if (field.key === "owner1IssuedIn" || field.key === "owner2IssuedIn") {
                const documentType = field.key === "owner1IssuedIn" ? owner1Type : owner2Type;
                if (documentType !== "Pasaporte") return null;
                const required = field.key === "owner1IssuedIn" || Boolean(owner2Name.trim());
                return <div key={field.key}>
                  <label className="label" htmlFor={fieldId}>Lugar de origen del pasaporte</label>
                  <input id={fieldId} name={fieldId} className="input" defaultValue={defaultValue}
                    placeholder="Ej.: Argentina" maxLength={100} required={required}/>
                </div>;
              }
              const required = field.key === "owner1IssuedIn" || (field.key === "owner2IssuedIn" && Boolean(owner2Name.trim())) ? true : field.required;
              const inputType = field.type === "number" || field.type === "date" || field.type === "email" || field.type === "tel" ? field.type : "text";
              const validationPattern = field.validation === "name" ? textOnlyPattern : field.validation === "phone" ? phonePattern : field.validation === "identity" ? identityNumberPattern : undefined;
              const configuredOptions = field.key === "propertyType"
                ? propertyTypes
                : ["owner1IssuedIn", "owner2IssuedIn"].includes(field.key)
                  ? identityCities
                  : null;
              const placeholders: Record<string, string> = {
                owner1Address: "Ej.: Zona Norte, calle Los Cedros #123",
                owner1Email: "nombre@correo.com",
                owner1Whatsapp: "71234567",
                owner2Name: "Ej.: Pedro Pérez",
                owner2IdentityNumber: "Ej.: 785462-1D",
                owner2Address: "Ej.: Barrio, calle y número",
                owner2Email: "nombre@correo.com",
                owner2Whatsapp: "71234567",
                propertyZone: "Ej.: Equipetrol",
                propertyUv: "Ej.: 15",
                propertyBlock: "Ej.: 3",
                propertyLot: "Ej.: 25",
                propertyRegistry: "Ej.: 7.01.1.99.0001234",
                propertyType: "Selecciona el tipo de inmueble",
                propertyAddress: "Ej.: Av. Beni, 4.º anillo, edificio Los Álamos",
                landArea: "Ej.: 320",
                builtArea: "Ej.: 180",
                bedroomCount: "Ej.: 3",
                suiteCount: "Ej.: 1",
                amountInWords: "Se completa desde el monto numérico",
                hectares: "Ej.: 25.5",
                department: "Ej.: Santa Cruz",
                province: "Ej.: Andrés Ibáñez",
                municipality: "Ej.: Santa Cruz de la Sierra",
              };
              const placeholder = placeholders[field.key] ?? (field.type === "textarea" ? `Ingresa ${field.label.toLowerCase()}` : `Ingresa ${field.label.toLowerCase()}`);
              const choices = configuredOptions
                ? [...new Set([...configuredOptions, ...(defaultValue ? [defaultValue] : [])])]
                : [];
              const input = configuredOptions ? <CorporateSelect
                id={fieldId}
                name={fieldId}
                defaultValue={defaultValue ?? ""}
                placeholder={placeholder}
                options={choices.map((option) => ({ value: option, label: option }))}
                required={required}
              /> : field.type === "tel" ? <ContractPhoneInput
                id={fieldId}
                name={fieldId}
                defaultValue={defaultValue ?? ""}
                required={required}
                placeholder={placeholder}
                validationClassName={validationClass(fieldId)}
                countries={countryCallingCodes}
                ariaInvalid={fieldValidation[fieldId]?.status === "error"}
                ariaDescribedBy={fieldValidation[fieldId] ? `${fieldId}Feedback` : undefined}
              /> : <input
                id={fieldId}
                name={fieldId}
                type={inputType}
                inputMode={field.type === "number" ? "decimal" : undefined}
                min={field.type === "number" ? 0 : undefined}
                step={field.type === "number" ? field.step ?? "any" : undefined}
                placeholder={placeholder}
                pattern={validationPattern}
                title={field.validation === "name" ? "Ingresa solo texto, espacios, apóstrofes, puntos o guiones." : field.validation === "phone" ? "Usa un teléfono válido con dígitos y, opcionalmente, +, espacios, paréntesis o guiones." : field.validation === "identity" ? "Ingresa de 4 a 12 dígitos; el complemento opcional lleva guion y 2 o 3 caracteres alfanuméricos con letras y números (ejemplo: 785462-1D)." : undefined}
                maxLength={field.validation === "identity" ? 16 : undefined}
                aria-invalid={fieldValidation[fieldId]?.status === "error"}
                aria-describedby={[field.validation === "identity" ? `${fieldId}Help` : "", fieldValidation[fieldId] ? `${fieldId}Feedback` : ""].filter(Boolean).join(" ") || undefined}
                value={field.key === "propertyAddress" ? propertyAddress : field.key === "owner2Name" ? owner2Name : undefined}
                defaultValue={field.key === "propertyAddress" || field.key === "owner2Name" ? undefined : defaultValue}
                onChange={field.key === "propertyAddress" ? (event) => setPropertyAddress(event.currentTarget.value) : field.key === "owner2Name" ? (event) => setOwner2Name(event.currentTarget.value) : undefined}
                className={`input min-w-0 flex-1 ${validationClass(fieldId)}`}
                required={required}
              />;
              return (
                <div key={`${tipo}-${field.key}`} className={field.type === "textarea" || field.type === "tel" || isAmountInWords ? "sm:col-span-2" : ""}>
                  <label className="label" htmlFor={fieldId}>{fieldLabel}{required ? "" : " (opcional)"}</label>
                  {field.type === "textarea" ? <textarea id={fieldId} name={fieldId} rows={3} defaultValue={defaultValue} className={`input ${validationClass(fieldId)}`} placeholder={placeholder} aria-invalid={fieldValidation[fieldId]?.status === "error"} aria-describedby={fieldValidation[fieldId] ? `${fieldId}Feedback` : undefined} required={required} /> : isAmountInWords ? <input id={fieldId} name={fieldId} value={amountWords} readOnly className="input bg-stone-50 uppercase dark:bg-carbon-950" placeholder={placeholder} aria-describedby="amountInWordsHelp" required={required} /> : unit ? <div className="flex min-w-0 items-stretch">{input}<span aria-hidden="true" className="inline-flex shrink-0 items-center rounded-r-xl border border-l-0 border-stone-300 bg-stone-50 px-3 text-sm font-semibold text-ink-soft dark:border-carbon-700 dark:bg-carbon-950 dark:text-carbon-200">{unit}</span></div> : input}
                  {(field.type === "email" || field.type === "tel") && fieldFeedback(fieldId, field.type === "email" ? "Correo electrónico válido." : "Número de WhatsApp válido.")}
                  {fieldValidation[fieldId]?.status === "error" && field.type !== "email" && field.type !== "tel" && fieldFeedback(fieldId)}
                  {field.validation === "identity" && <p id={`${fieldId}Help`} className="mt-1 text-xs text-ink-mute dark:text-carbon-400">4–12 dígitos; complemento opcional de 2–3 caracteres con letras y números, separado por guion. Ejemplo: 785462-1D.</p>}
                  {isAmountInWords && <p id="amountInWordsHelp" className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Se actualiza automáticamente al cambiar el monto.</p>}
                </div>
              );
            })}
            {templateBased && section === "Segundo propietario (opcional)" && <div className="space-y-4 sm:col-span-2">
              {additionalOwners.map((owner, index) => {
                const position = index + 3;
                const updateOwner = (key: keyof AdditionalContractOwner, value: string) => {
                  setAdditionalOwners((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
                };
                return <fieldset key={`additional-owner-${index}`} className="rounded-xl border border-stone-200 bg-stone-50/50 p-4 dark:border-carbon-700 dark:bg-carbon-950/30">
                  <legend className="px-1 text-sm font-semibold text-ink dark:text-white">Propietario {position}</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor={`additional-owner-${index}-name`}>Nombre completo</label>
                      <input id={`additional-owner-${index}-name`} value={owner.fullName} onChange={(event) => updateOwner("fullName", event.target.value)} className={`input ${validationClass(`additional-owner-${index}-name`)}`} placeholder="Ej.: Pedro Pérez" aria-invalid={fieldValidation[`additional-owner-${index}-name`]?.status === "error"} aria-describedby={fieldValidation[`additional-owner-${index}-name`] ? `additional-owner-${index}-nameFeedback` : undefined} required pattern={textOnlyPattern} maxLength={160} title="Ingresa un nombre usando letras, espacios, apóstrofes, puntos o guiones." />
                      {fieldFeedback(`additional-owner-${index}-name`)}
                    </div>
                    <OwnerDocumentField id={`additional-owner-${index}-identity`}
                      initialType={owner.documentType} selectedType={initialOwnerDocumentType(owner.documentType, owner.identityNumber)} initialNumber={owner.identityNumber}
                      value={owner.identityNumber} onChange={(value) => updateOwner("identityNumber", value)}
                      onTypeChange={(value) => setAdditionalOwners((current) => current.map((item, itemIndex) => itemIndex === index
                        ? { ...item, documentType: initialOwnerDocumentType(value), identityIssuedIn: value === "Pasaporte" ? item.identityIssuedIn : "" } : item))}
                      className={validationClass(`additional-owner-${index}-identity`)}
                      invalid={fieldValidation[`additional-owner-${index}-identity`]?.status === "error"}
                      feedback={fieldFeedback(`additional-owner-${index}-identity`)} />
                    {initialOwnerDocumentType(owner.documentType, owner.identityNumber) === "Pasaporte" && <div>
                      <label className="label" htmlFor={`additional-owner-${index}-issued-in`}>Lugar de origen del pasaporte</label>
                      <input id={`additional-owner-${index}-issued-in`} className="input" value={owner.identityIssuedIn}
                        onChange={(event) => updateOwner("identityIssuedIn", event.target.value)}
                        placeholder="Ej.: Argentina" maxLength={100} required/>
                    </div>}
                    <div>
                      <label className="label" htmlFor={`additional-owner-${index}-address`}>Domicilio</label>
                      <input id={`additional-owner-${index}-address`} value={owner.address} onChange={(event) => updateOwner("address", event.target.value)} className={`input ${validationClass(`additional-owner-${index}-address`)}`} placeholder="Ej.: Barrio, calle y número" aria-invalid={fieldValidation[`additional-owner-${index}-address`]?.status === "error"} aria-describedby={fieldValidation[`additional-owner-${index}-address`] ? `additional-owner-${index}-addressFeedback` : undefined} required maxLength={300} />
                      {fieldFeedback(`additional-owner-${index}-address`)}
                    </div>
                    <button type="button" className="btn-ghost justify-self-start text-red-700 dark:text-red-300" onClick={() => setAdditionalOwners((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Quitar propietario {position}</button>
                  </div>
                </fieldset>;
              })}
              <button
                type="button"
                className="btn-ghost"
                disabled={additionalOwners.length >= 18}
                onClick={() => setAdditionalOwners((current) => [...current, { fullName: "", identityNumber: "", documentType: "CI", identityIssuedIn: "", address: "" }])}
              >
                + Agregar otro propietario
              </button>
              {additionalOwners.length >= 18 && <p className="text-xs text-ink-mute dark:text-carbon-400">Se alcanzó el máximo de 20 propietarios en el contrato.</p>}
            </div>}
          </div>
        </fieldset>
        );
      })}

      <section className="rounded-xl border border-stone-200 p-4 dark:border-carbon-800 lg:col-span-2">
        <label className="label" htmlFor="notas">Notas internas (opcional)</label>
        <textarea id="notas" name="notas" rows={3} defaultValue={contract?.notas} className={`input ${validationClass("notas")}`} placeholder="Agrega información útil para la revisión legal, si corresponde." aria-invalid={fieldValidation.notas?.status === "error"} aria-describedby={fieldValidation.notas ? "notasFeedback" : undefined} />
      </section>

      {contract?.estado === "observado" && <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 dark:border-gold-500/40 dark:bg-gold-500/5 sm:p-5 lg:col-span-2">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-ink dark:text-white">Revisar documentación de respaldo</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Conserva los archivos correctos, retira los observados y agrega imágenes o PDF. Al guardar, el contrato se reenviará a revisión. Debes conservar al menos {MIN_CONTRACT_EVIDENCE_FILES} documentos entre imágenes y PDF y no superar {MAX_CONTRACT_EVIDENCE_IMAGES} archivos.</p>
        </div>
        {contract.evidencias?.length ? <ul className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {contract.evidencias.map((evidence, index) => {
            const retained = retainedEvidenceIds.includes(evidence.id);
            return <li key={evidence.id} className={`overflow-hidden rounded-xl border bg-white dark:bg-carbon-950/50 ${retained ? "border-stone-200 dark:border-carbon-700" : "border-rose-300 opacity-60 dark:border-rose-500/40"}`}>
              {evidence.mimeType === "application/pdf"
                ? <div className="grid h-36 w-full place-items-center bg-red-50 text-sm font-bold text-red-700 dark:bg-red-500/10 dark:text-red-200">Documento PDF</div>
                : <Image src={`/api/contratos/${contract.id}/evidencias/${evidence.id}`} alt={`Imagen de respaldo ${index + 1}`} width={320} height={220} unoptimized className="h-36 w-full bg-stone-100 object-contain dark:bg-carbon-900" />}
              <div className="p-3">
                <p className="truncate text-xs font-medium text-ink dark:text-carbon-100">{evidence.fileName}</p>
                {evidence.mimeType === "application/pdf" && <a href={`/api/contratos/${contract.id}/evidencias/${evidence.id}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex text-xs font-semibold text-gold-800 underline underline-offset-2 dark:text-gold-200">Abrir PDF</a>}
                <button type="button" onClick={() => setRetainedEvidenceIds((current) => retained ? current.filter((id) => id !== evidence.id) : [...current, evidence.id])} className={`mt-2 text-xs font-semibold underline underline-offset-2 ${retained ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}>
                  {retained ? "Quitar al guardar" : evidence.mimeType === "application/pdf" ? "Conservar PDF" : "Conservar imagen"}
                </button>
              </div>
            </li>;
          })}
        </ul> : <p className="mb-4 text-sm text-amber-900 dark:text-gold-100">Este contrato todavía no tiene imágenes de respaldo asociadas.</p>}
        <input type="hidden" name="retainedEvidenceIds" value={JSON.stringify(retainedEvidenceIds)} />
      </section>}

      {evidenceSessionId && (!contract || contract.estado === "observado") && <>
        <input type="hidden" name="evidenceSessionId" value={evidenceSessionId} />
        <ContractEvidenceUploader sessionId={evidenceSessionId} existingCount={contract?.estado === "observado" ? retainedEvidenceIds.length : 0} onChange={onEvidenceChange} />
      </>}

      {state.error && <p role="alert" className="text-sm text-red-700 lg:col-span-2">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-emerald-700 lg:col-span-2">{state.ok}</p>}
      <div className="flex flex-col gap-2 lg:col-span-2">
        {(!contract || contract.estado === "observado") && retainedEvidenceIds.length + evidenceIds.length < MIN_CONTRACT_EVIDENCE_FILES && <p className="text-xs text-ink-mute dark:text-carbon-400">Debes conservar o adjuntar al menos {MIN_CONTRACT_EVIDENCE_FILES} documentos entre imágenes y PDF.</p>}
        <SubmitButton disabled={(!contract || contract.estado === "observado") && (retainedEvidenceIds.length + evidenceIds.length < MIN_CONTRACT_EVIDENCE_FILES || retainedEvidenceIds.length + evidenceIds.length > MAX_CONTRACT_EVIDENCE_IMAGES || evidenceUploading)}>{contract ? "Guardar cambios y reenviar" : "Crear y enviar a Legal"}</SubmitButton>
      </div>
    </form>
  );
}
