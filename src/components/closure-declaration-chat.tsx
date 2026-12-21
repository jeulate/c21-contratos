"use client";

import { ModalViewport } from "@/components/modal-viewport";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import flatpickr from "flatpickr";
import { Spanish } from "flatpickr/dist/l10n/es.js";
import type { FormState } from "@/app/actions";
import { lookupC21PropertyAction, submitClosureDeclaration } from "@/app/actions";
import { ClosureAmountInput } from "@/components/closure-amount-input";
import { CorporateSelect, type CorporateSelectOption } from "@/components/corporate-select";
import { closurePropertyPriceValue, formatClosurePropertyPrice } from "@/lib/closure-property-price";
import { calculateClosureCommission } from "@/lib/closure-commission";
import { compressBrowserImageToWebp } from "@/lib/compress-browser-image";
import type { ClosureCategory } from "@/lib/closure-settings";
import type { PropiedadC21 } from "@/lib/services/propiedades-c21";

type AdvisorOption = { username: string; name: string };
type Data = Record<string, string>;
type ReceiptSlot = "payment" | "office" | "teamLeader";
type ReceiptFiles = Partial<Record<ReceiptSlot, File>>;
type ReceiptProgress = Partial<Record<ReceiptSlot, { status: "processing" | "ready" | "error"; value: number }>>;
type Field = { name: string; label: string; placeholder?: string; type?: "text" | "date" | "number" | "tel" | "select" | "advisor"; options?: readonly string[] };

function ClosureDatePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const picker = flatpickr(input, {
      locale: Spanish,
      dateFormat: "d/m/Y",
      ariaDateFormat: "d/m/Y",
      defaultDate: value ? new Date(`${value}T12:00:00`) : undefined,
      monthSelectorType: "static",
      appendTo: document.body,
      disableMobile: true,
      onChange: (dates, _dateString, instance) => onChange(dates[0] ? instance.formatDate(dates[0], "Y-m-d") : ""),
    });
    return () => picker.destroy();
  // The picker is recreated only when the form is reset or initialized.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className="relative"><input ref={inputRef} id="closure-closing-date" type="text" className="input h-[42px] cursor-pointer pr-10" placeholder="Selecciona una fecha" autoComplete="off" readOnly aria-label="Fecha del cierre"/><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-700 dark:text-gold-300"><path strokeLinecap="round" strokeLinejoin="round" d="M8 3v3m8-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z"/></svg></div>;
}

function propertyCurrency(property?: PropiedadC21): "BOB" | "USD" {
  const currency = `${property?.moneda ?? ""} ${property?.precio ?? ""}`.toLocaleLowerCase("es");
  return /\busd\b|\bus\$\b|\$us|d[oó]lar|\$/.test(currency) ? "USD" : "BOB";
}

const steps: { title: string; text: string; fields: Field[] }[] = [
  { title: "Identifiquemos el inmueble", text: "Escribe el ID de la publicación para consultar y recuperar sus datos oficiales de C21.", fields: [{ name: "propertyId", label: "ID del inmueble", placeholder: "Ej.: 132404" }] },
  { title: "¿Cómo se registró la operación?", text: "Confirma la fecha y dinos si participaste como captador.", fields: [{ name: "closingDate", label: "Fecha del cierre", type: "date" }, { name: "transactionType", label: "Tipo de operación", type: "select", options: ["VENTA", "ALQUILER", "ANTICRÉTICO"] }] },
  { title: "Asesores participantes", text: "Indica tu participación y quién realizó el otro rol.", fields: [] },
  { title: "Datos de la transacción", text: "Confirma la moneda y registra el monto real del cierre. Para operaciones en dólares, indica el tipo de cambio aplicado.", fields: [{ name: "transactionCurrency", label: "Moneda del cierre", type: "select", options: ["BOB", "USD"] }, { name: "transactionAmount", label: "Monto de la transacción", type: "number", placeholder: "0.00" }, { name: "exchangeRate", label: "Tipo de cambio a bolivianos", type: "number", placeholder: "Ej.: 6.96" }, { name: "exclusive", label: "¿La operación fue exclusiva?", type: "select", options: ["si", "no"] }] },
  { title: "Propietario y cliente", text: "Añade los nombres y teléfonos para completar la declaratoria.", fields: [{ name: "ownerName", label: "Nombre del propietario", placeholder: "Nombre completo" }, { name: "ownerPhone", label: "Teléfono del propietario", type: "tel", placeholder: "+591 …" }, { name: "clientName", label: "Nombre del cliente", placeholder: "Nombre completo" }, { name: "clientPhone", label: "Teléfono del cliente", type: "tel", placeholder: "+591 …" }] },
];

const propertyLabels: Record<string, string> = { propertyId: "ID de C21", propertyTitle: "Título", propertyAddress: "Dirección", propertyType: "Tipo de inmueble", transactionType: "Operación", price: "Precio publicado", propertyUrl: "Publicación" };
const reviewLabels: Record<string, string> = {
  captadorUsername: "Asesor captador", colocadorUsername: "Asesor colocador", closingDate: "Fecha del cierre",
  transactionType: "Tipo de operación", registrationRole: "Rol de registro", exchangeRate: "Tipo de cambio", transactionCurrency: "Moneda declarada",
  exclusive: "Exclusividad", propertyId: "ID del inmueble", propertyAddress: "Dirección", propertyType: "Tipo de inmueble",
  propertyTitle: "Título del inmueble", propertyUrl: "Publicación", transactionAmount: "Monto de la transacción",
  ownerName: "Propietario", ownerPhone: "Teléfono del propietario", clientName: "Cliente", clientPhone: "Teléfono del cliente",
  captadorExternalName: "Captador externo", captadorExternalOffice: "Oficina del captador externo", captadorExternalPhone: "Teléfono del captador externo",
  colocadorExternalName: "Colocador externo", colocadorExternalOffice: "Oficina del colocador externo", colocadorExternalPhone: "Teléfono del colocador externo",
};

export function ClosureDeclarationChat({ advisors, currentUsername, commissionSetup, commissionAccount }: {
  advisors: AdvisorOption[];
  currentUsername: string;
  commissionSetup: { nationalPercent: number; category: ClosureCategory; isTeam: boolean; teamName?: string; teamLeaderName?: string };
  commissionAccount: { bank: string; account: string; holder: string; taxId: string };
}) {
  const router = useRouter();
  const [step, setStep] = useState(-1);
  const [data, setData] = useState<Data>({ closingDate: new Date().toISOString().slice(0, 10), transactionType: "VENTA", transactionCurrency: "BOB", exchangeRate: "", exclusive: "si" });
  const [isCaptador, setIsCaptador] = useState("");
  const [isColocador, setIsColocador] = useState("");
  const [otherParticipant, setOtherParticipant] = useState("");
  const [otherParticipantSource, setOtherParticipantSource] = useState("");
  const [lookupState, setLookupState] = useState<{ loading: boolean; message?: string; error?: boolean; property?: PropiedadC21 }>({ loading: false });
  const [receipts, setReceipts] = useState<ReceiptFiles>({});
  const [receiptProgress, setReceiptProgress] = useState<ReceiptProgress>({});
  const [receiptError, setReceiptError] = useState("");
  const [state, setState] = useState<FormState>({});
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const current = steps[step];
  const setValue = (name: string, value: string) => setData((previous) => ({ ...previous, [name]: value }));
  const roleValid = isCaptador === "si" || isColocador === "si";
  const otherRole = isCaptador === "si" ? "colocador" : "captador";
  const participantValid = roleValid && (isCaptador === "si" && isColocador === "si" || Boolean(otherParticipantSource) && (otherParticipantSource === "externo" ? Boolean(data[`${otherRole}ExternalName`]?.trim() && data[`${otherRole}ExternalOffice`]?.trim() && data[`${otherRole}ExternalPhone`]?.trim()) : Boolean(otherParticipant)));
  const transactionFieldsValid = current?.fields.every((field) =>
    field.name === "exchangeRate" && data.transactionCurrency !== "USD" ||
    (field.name === "ownerName" || field.name === "ownerPhone") && isCaptador !== "si" ||
    (field.name === "clientName" || field.name === "clientPhone") && isColocador !== "si" ||
    Boolean(data[field.name]?.trim()),
  ) ?? false;
  const contactFieldsValid = step !== 4 || (isCaptador === "si" ? Boolean(data.ownerName?.trim() && data.ownerPhone?.trim()) : true) && (isColocador === "si" ? Boolean(data.clientName?.trim() && data.clientPhone?.trim()) : true);
  const canContinue = transactionFieldsValid && contactFieldsValid && (step !== 0 || Boolean(lookupState.property)) && (step !== 1 || Boolean(isCaptador)) && (step !== 2 || participantValid);
  const contactFieldIsVisible = (name: string) => name.startsWith("owner") ? isCaptador === "si" : name.startsWith("client") ? isColocador === "si" : true;
  const amount = Number(data.transactionAmount ?? 0);
  const exchangeRate = Number(data.exchangeRate) > 0 ? Number(data.exchangeRate) : 1;
  const sameAdvisor = isCaptador === "si" && isColocador === "si";
  const commissionPreview = amount > 0 ? calculateClosureCommission({ amount: amount * exchangeRate, transactionType: (data.transactionType ?? "VENTA") as "VENTA" | "ALQUILER" | "ANTICRÉTICO", sameAdvisor, nationalPercent: commissionSetup.nationalPercent, category: commissionSetup.category, isTeam: commissionSetup.isTeam }) : null;
  const requiredSlots: ReceiptSlot[] = commissionSetup.isTeam ? ["office", "teamLeader"] : ["payment"];
  const receiptsReady = requiredSlots.every((slot) => receipts[slot] && receiptProgress[slot]?.status === "ready");
  const receiptProcessing = requiredSlots.some((slot) => receiptProgress[slot]?.status === "processing");

  const searchProperty = async () => {
    setLookupState({ loading: true });
    const result = await lookupC21PropertyAction(data.propertyId ?? "");
    if (result.error || !result.property) {
      setLookupState({ loading: false, error: true, message: result.error ?? "No se pudo consultar el inmueble." });
      return;
    }
    const currency = propertyCurrency(result.property);
    setData((previous) => ({ ...previous, propertyId: result.property.id, propertyAddress: result.property.direccion ?? "Dirección no publicada en C21", propertyType: result.property.tipoInmueble ?? "No especificado", propertyTitle: result.property.titulo, propertyUrl: result.property.url, transactionCurrency: currency, transactionAmount: closurePropertyPriceValue(result.property.precio), exchangeRate: "", exclusive: "si", ...(result.property.tipoOperacion ? { transactionType: result.property.tipoOperacion } : {}) }));
    setLookupState({ loading: false, property: result.property, message: "Publicación localizada. Los datos mostrados se recuperaron de C21 y no se pueden editar." });
  };

  const handleFile = async (slot: ReceiptSlot, file?: File) => {
    if (!file) return;
    setReceiptError("");
    setReceipts((previous) => ({ ...previous, [slot]: undefined }));
    setReceiptProgress((previous) => ({ ...previous, [slot]: { status: "processing", value: 0 } }));
    try {
      const compressed = await compressBrowserImageToWebp(file, (value) => {
        setReceiptProgress((previous) => ({ ...previous, [slot]: { status: "processing", value } }));
      });
      setReceipts((previous) => ({ ...previous, [slot]: compressed }));
      setReceiptProgress((previous) => ({ ...previous, [slot]: { status: "ready", value: 100 } }));
    } catch (error) {
      setReceiptProgress((previous) => ({ ...previous, [slot]: { status: "error", value: 0 } }));
      setReceiptError(error instanceof Error ? error.message : "No se pudo preparar el comprobante.");
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState({});
    const captadorIsExternal = isCaptador !== "si" && otherParticipantSource === "externo";
    const colocadorIsExternal = isCaptador === "si" && isColocador !== "si" && otherParticipantSource === "externo";
    const role = isCaptador === "si" ? (isColocador === "si" ? "AMBOS" : "CAPTADOR") : "COLOCADOR";
    const participantUsername = otherParticipantSource === "oficina" ? otherParticipant : "";
    const capUsername = isCaptador === "si" ? currentUsername : captadorIsExternal ? "externo" : participantUsername;
    const colocadorUser = isCaptador === "si" && isColocador === "si" ? currentUsername : isCaptador === "si" ? (colocadorIsExternal ? "externo" : participantUsername) : currentUsername;
    const formData = new FormData(event.currentTarget);
    formData.set("registrationRole", role);
    formData.set("captadorUsername", capUsername);
    formData.set("colocadorUsername", colocadorUser);
    formData.set("captadorExternal", captadorIsExternal ? "si" : "no");
    formData.set("colocadorExternal", colocadorIsExternal ? "si" : "no");
    if (captadorIsExternal) {
      formData.set("captadorExternalName", data.captadorExternalName ?? "");
      formData.set("captadorExternalOffice", data.captadorExternalOffice ?? "");
      formData.set("captadorExternalPhone", data.captadorExternalPhone ?? "");
    }
    if (colocadorIsExternal) {
      formData.set("colocadorExternalName", data.colocadorExternalName ?? "");
      formData.set("colocadorExternalOffice", data.colocadorExternalOffice ?? "");
      formData.set("colocadorExternalPhone", data.colocadorExternalPhone ?? "");
    }
    if (data.transactionCurrency !== "USD") formData.set("exchangeRate", "1");
    for (const slot of requiredSlots) {
      const key = slot === "payment" ? "paymentReceipt" : slot === "office" ? "officeReceipt" : "teamLeaderReceipt";
      if (receipts[slot]) formData.set(key, receipts[slot]!);
    }
    startTransition(async () => {
      const result = await submitClosureDeclaration({}, formData);
      setState(result);
      if (result.ok) {
        setReceipts({});
        setConfirmationOpen(true);
      }
    });
  };

  const renderField = (field: Field) => {
    if ((field.name.startsWith("owner") || field.name.startsWith("client")) && !contactFieldIsVisible(field.name)) return null;
    const selectOptions: CorporateSelectOption[] = field.type === "select"
      ? (field.options ?? []).map((option) => ({ value: option, label: option === "si" ? "Sí" : option === "no" ? "No" : option === "BOB" ? "Bolivianos (Bs)" : option === "USD" ? "Dólares estadounidenses (USD)" : option }))
      : field.type === "advisor" ? advisors.map((advisor) => ({ value: advisor.username, label: advisor.name })) : [];
    if (field.name === "transactionAmount") return <label key={field.name} className="min-w-0">
      <span className="label">Monto de la transacción ({data.transactionCurrency === "USD" ? "USD" : "Bs"})</span>
      <ClosureAmountInput value={data.transactionAmount ?? ""} onChange={(value) => setValue("transactionAmount", value)} />
    </label>;
    if (field.name === "closingDate") return <label key={field.name} className="min-w-0"><span className="label">{field.label}</span><ClosureDatePicker value={data.closingDate ?? ""} onChange={(value) => setValue("closingDate", value)}/></label>;
    const input = field.type === "select" || field.type === "advisor"
      ? <CorporateSelect id={`closure-${field.name}`} options={selectOptions} value={data[field.name] ?? ""} placeholder="Selecciona…" searchable={field.type === "advisor"} searchPlaceholder="Buscar asesor…" onValueChange={(value) => {
        if (field.name === "transactionCurrency") {
          setData((previous) => ({ ...previous, transactionCurrency: value, transactionAmount: value === propertyCurrency(lookupState.property) ? closurePropertyPriceValue(lookupState.property?.precio) : "", exchangeRate: "" }));
          return;
        }
        setValue(field.name, value);
      }} />
      : <input className="input" type={field.type ?? "text"} step={field.name === "transactionAmount" || field.name === "exchangeRate" ? "any" : undefined} placeholder={field.placeholder} value={data[field.name] ?? ""} readOnly={field.name === "propertyId" && Boolean(lookupState.property)} onChange={(event) => { setValue(field.name, event.target.value); if (field.name === "propertyId") { setLookupState({ loading: false }); setData((previous) => ({ ...previous, propertyId: event.target.value, propertyAddress: "", propertyType: "", propertyTitle: "", propertyUrl: "", transactionAmount: "", exchangeRate: "" })); } }} />;
    if (field.name === "transactionType" && lookupState.property?.tipoOperacion) return <div key={field.name}><span className="label">{field.label}</span><p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm font-medium dark:border-carbon-700 dark:bg-carbon-900">{lookupState.property.tipoOperacion}</p><input type="hidden" name="transactionType" value={lookupState.property.tipoOperacion} /></div>;
    const conditionalRequired = field.name === "ownerName" || field.name === "ownerPhone" ? isCaptador === "si" : field.name === "clientName" || field.name === "clientPhone" ? isColocador === "si" : false;
    if ((field.name === "exchangeRate" && data.transactionCurrency !== "USD") || (field.name === "exchangeRate" && data.transactionCurrency === "USD" && !lookupState.property)) return null;
    return <label key={field.name} className="min-w-0"><span className="label">{field.name === "transactionAmount" ? `Monto de la transacción (${data.transactionCurrency === "USD" ? "USD" : "Bs"})` : field.name === "ownerName" || field.name === "ownerPhone" || field.name === "clientName" || field.name === "clientPhone" ? `${field.label} · ${conditionalRequired ? "obligatorio" : "opcional"}` : field.name === "exchangeRate" ? "Tipo de cambio a bolivianos · obligatorio" : field.label}</span>{input}{field.name === "exchangeRate" && <span className="mt-1 block text-[11px] text-ink-mute dark:text-carbon-400">Indica cuántos bolivianos equivalen a una unidad de la moneda declarada.</span>}</label>;
  };

  const choiceButton = (label: string, value: string, selected: boolean, onClick: () => void) => <button type="button" aria-pressed={selected} onClick={onClick} className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${selected ? "border-gold-500 bg-gold-100 text-gold-900 ring-2 ring-gold-500/40 dark:bg-gold-500/15 dark:text-gold-100" : "border-stone-200 bg-white hover:border-gold-400 dark:border-carbon-700 dark:bg-carbon-900"}`}>{label}</button>;

  const continueStep = () => {
    if (step === 2) {
      const role = isCaptador === "si" ? (isColocador === "si" ? "AMBOS" : "CAPTADOR") : "COLOCADOR";
      const external = otherParticipantSource === "externo";
      const otherRoleName = isCaptador === "si" ? "colocador" : "captador";
      setData((previous) => ({
        ...previous,
        registrationRole: role,
        captadorUsername: isCaptador === "si" ? currentUsername : external ? "externo" : otherParticipant,
        colocadorUsername: isCaptador === "si" ? (isColocador === "si" ? currentUsername : external ? "externo" : otherParticipant) : currentUsername,
        ...(external ? { [`${otherRoleName}External`]: "si" } : {}),
      }));
    }
    setStep((value) => value + 1);
  };

  return <div className="mx-auto grid min-w-0 max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
    <section className="panel flex min-h-[620px] min-w-0 flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-stone-200 p-4 dark:border-carbon-800"><span className="grid h-10 w-10 place-items-center rounded-full bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">C21</span><div><h2 className="text-sm font-semibold">Declaratoria de cierre</h2><p className="text-xs text-ink-mute dark:text-carbon-400">Asistente de tu oficina</p></div><span className="ml-auto rounded-full bg-emerald-50 px-2 py-1 text-[10px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Borrador local</span></div>
      <div className="flex-1 space-y-5 overflow-y-auto bg-stone-50/70 p-4 sm:p-6 dark:bg-carbon-950/40">
        <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm leading-6">Hola. Te guiaré para registrar el cierre. La declaratoria se enviará al administrador de tu oficina para su revisión.</p></div>
        {step >= 0 && <><div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-gold-600 p-4 text-white shadow-sm"><p className="text-sm">Quiero declarar un cierre.</p></div><div className="max-w-[95%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm font-semibold">{current?.title}</p><p className="mt-1 text-xs leading-5 text-ink-mute dark:text-carbon-400">{current?.text}</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{current?.fields.map(renderField)}</div>
          {step === 1 && <fieldset className="mt-4 space-y-2"><legend className="label">¿Tú fuiste el asesor captador?</legend><div className="grid gap-2 sm:grid-cols-2">{choiceButton("Sí, fui captador", "si", isCaptador === "si", () => setIsCaptador("si"))}{choiceButton("No fui captador", "no", isCaptador === "no", () => { setIsCaptador("no"); setIsColocador(""); })}</div></fieldset>}
          {step === 2 && <div className="mt-4 space-y-4">
            <fieldset className="space-y-2"><legend className="label">{isCaptador === "si" ? "¿También fuiste el asesor colocador?" : "¿Fuiste el asesor colocador?"}</legend><div className="grid gap-2 sm:grid-cols-2">{choiceButton("Sí, fui colocador", "si", isColocador === "si", () => setIsColocador("si"))}{choiceButton("No fui colocador", "no", isColocador === "no", () => setIsColocador("no"))}</div></fieldset>
            {isCaptador !== "" && isColocador !== "" && isCaptador !== isColocador && <fieldset className="space-y-2"><legend className="label">¿El otro asesor pertenece a tu oficina?</legend><div className="grid gap-2 sm:grid-cols-2">{choiceButton("Sí, es de mi oficina", "oficina", otherParticipantSource === "oficina", () => { setOtherParticipantSource("oficina"); setData((previous) => ({ ...previous, captadorExternalName: "", captadorExternalOffice: "", captadorExternalPhone: "", colocadorExternalName: "", colocadorExternalOffice: "", colocadorExternalPhone: "" })); })}{choiceButton("No, es asesor externo", "externo", otherParticipantSource === "externo", () => { setOtherParticipantSource("externo"); setOtherParticipant(""); })}</div></fieldset>}
            {isCaptador !== "" && isColocador !== "" && isCaptador !== isColocador && otherParticipantSource === "oficina" && <label><span className="label">Asesor de tu oficina</span><CorporateSelect id="closure-other-advisor" options={advisors.filter((advisor) => advisor.username !== currentUsername).map((advisor) => ({ value: advisor.username, label: advisor.name }))} value={otherParticipant} placeholder="Selecciona asesor" searchable searchPlaceholder="Buscar asesor…" onValueChange={setOtherParticipant} /></label>}
            {isCaptador !== "" && isColocador !== "" && isCaptador !== isColocador && otherParticipantSource === "externo" && <div className="grid gap-3 sm:grid-cols-2"><label><span className="label">Oficina del asesor externo</span><input className="input" value={data[`${otherRole}ExternalOffice`] ?? ""} onChange={(event) => setValue(`${otherRole}ExternalOffice`, event.target.value)} placeholder="Nombre de oficina" /></label><label><span className="label">Nombre del asesor externo</span><input className="input" value={data[`${otherRole}ExternalName`] ?? ""} onChange={(event) => setValue(`${otherRole}ExternalName`, event.target.value)} placeholder="Nombre completo" /></label><label><span className="label">Teléfono del asesor externo</span><input className="input" type="tel" value={data[`${otherRole}ExternalPhone`] ?? ""} onChange={(event) => setValue(`${otherRole}ExternalPhone`, event.target.value)} placeholder="+591 …" /></label></div>}
            {isCaptador === "no" && isColocador === "no" && <p role="alert" className="text-sm text-red-600 dark:text-red-300">Debes haber participado como captador, colocador o en ambos roles para registrar el cierre.</p>}
          </div>}
          {step === 0 && <>{lookupState.message && <p role={lookupState.error ? "alert" : "status"} className={`mt-3 text-xs ${lookupState.error ? "text-red-600 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{lookupState.message}</p>}{lookupState.property && <div className="mt-4 rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><p className="text-sm font-semibold">Información recuperada del portal</p><dl className="mt-3 grid gap-2 sm:grid-cols-2">{Object.entries({ propertyId: data.propertyId, propertyTitle: data.propertyTitle, propertyAddress: data.propertyAddress, propertyType: data.propertyType, ...(lookupState.property.tipoOperacion ? { transactionType: lookupState.property.tipoOperacion } : {}), ...(lookupState.property.precio ? { price: `${formatClosurePropertyPrice(lookupState.property.precio)}${lookupState.property.moneda ? ` ${lookupState.property.moneda}` : ""}` } : {}), propertyUrl: data.propertyUrl }).map(([key, value]) => <div key={key} className="min-w-0 rounded-lg bg-white/70 p-2 dark:bg-carbon-900/70"><dt className="text-[11px] text-ink-mute dark:text-carbon-400">{propertyLabels[key] ?? "Precio publicado"}</dt><dd className="mt-1 break-words text-xs font-medium">{value || "No informado"}</dd></div>)}</dl></div>}</>}
          {step === 3 && lookupState.property && <p className="mt-3 rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-900 dark:bg-gold-500/10 dark:text-gold-100">{lookupState.property.precio ? `Precio publicado: ${formatClosurePropertyPrice(lookupState.property.precio)}${lookupState.property.moneda ? ` ${lookupState.property.moneda}` : ""}. ` : "El portal no informó precio. "}El monto se puede ajustar al valor acordado en el cierre.</p>}
          <div className="mt-4 flex flex-wrap justify-between gap-2">{step > 0 ? <button type="button" onClick={() => setStep((value) => Math.max(0, value - 1))} className="btn-ghost">Atrás</button> : <span /> }<div className="flex flex-wrap gap-2">{step === 0 && (lookupState.property ? <button type="button" onClick={() => { setLookupState({ loading: false }); setData((previous) => ({ ...previous, propertyId: "", propertyAddress: "", propertyType: "", propertyTitle: "", propertyUrl: "", transactionAmount: "", exchangeRate: "" })); }} className="btn-ghost inline-flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="M20 11a8 8 0 0 0-14.9-3M4 5v3h3m-3 5a8 8 0 0 0 14.9 3M20 19v-3h-3"/></svg>Nueva búsqueda de ID</button> : <button type="button" onClick={searchProperty} disabled={lookupState.loading || !/^\d{3,12}$/.test(data.propertyId ?? "")} className="btn inline-flex items-center gap-2 shadow-md shadow-gold-900/20"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><circle cx="10.8" cy="10.8" r="6.3"/><path strokeLinecap="round" d="m16 16 4.5 4.5"/></svg>{lookupState.loading ? "Buscando…" : "Buscar inmueble"}</button>)}{step < steps.length - 1 && (step !== 0 || lookupState.property) ? <button type="button" disabled={!canContinue} onClick={continueStep} className={`btn inline-flex items-center gap-2 shadow-md shadow-gold-900/20 ${!canContinue ? "opacity-45 grayscale" : "ring-2 ring-gold-500/30 ring-offset-2"}`}>Continuar<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></button> : step === steps.length - 1 ? <button type="button" disabled={!canContinue} onClick={() => setStep(steps.length)} className={`btn shadow-md shadow-gold-900/20 ${!canContinue ? "opacity-45 grayscale" : "ring-2 ring-gold-500/30 ring-offset-2"}`}>Verificar cierre</button> : null}</div></div></div></>}
        {step === steps.length && <div className="max-w-[95%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm font-semibold">Revisa tus datos antes de enviar</p><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{Object.entries(data).filter(([name]) => contactFieldIsVisible(name)).map(([name, value]) => <div key={name} className="rounded-lg bg-stone-50 p-2 dark:bg-carbon-900"><dt className="text-ink-mute dark:text-carbon-400">{reviewLabels[name] ?? name}</dt><dd className="mt-1 break-words font-medium">{name.toLowerCase().includes("username") ? advisors.find((advisor) => advisor.username === value)?.name ?? value : name === "exchangeRate" && !value ? "1 (sin conversión)" : name.endsWith("External") ? value === "si" ? "Sí" : "No" : value}</dd></div>)}</dl>
          {commissionPreview && <section className="mt-4 rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold">Comisión y pagos estimados</h3><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Categoría {commissionSetup.category.name}{commissionSetup.isTeam ? ` · Team ${commissionSetup.teamName ?? ""}` : " · Individual"}</p></div><p className="text-lg font-semibold">Bs {commissionPreview.commissionAmount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</p></div><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-ink-mute dark:text-carbon-400">Base de comisión ({commissionPreview.commissionBasePercent}%)</dt><dd className="font-medium">Bs {commissionPreview.commissionBaseAmount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Pago estimado al asesor</dt><dd className="font-medium">Bs {commissionPreview.advisorPayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Oficina nacional</dt><dd className="font-medium">Bs {commissionPreview.nationalOfficePayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Pago a oficina</dt><dd className="font-medium">Bs {commissionPreview.localOfficePayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div>{commissionSetup.isTeam && <div><dt className="text-ink-mute dark:text-carbon-400">Pago al Team Leader · {commissionSetup.teamLeaderName ?? "sin asignar"}</dt><dd className="font-medium">Bs {commissionPreview.teamLeaderPayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div>}</dl><p className="mt-3 text-[11px] text-ink-mute dark:text-carbon-400">Los importes se vuelven a calcular en el servidor con la configuración vigente de tu oficina.</p></section>}
          <section className="mt-4 rounded-xl border border-stone-200 p-4 dark:border-carbon-700"><h3 className="text-sm font-semibold">Cuenta para el depósito a la oficina</h3><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{[["Banco", commissionAccount.bank], ["Cuenta", commissionAccount.account], ["Titular", commissionAccount.holder], ["NIT/CI", commissionAccount.taxId]].map(([label, value]) => <div key={label}><dt className="text-ink-mute dark:text-carbon-400">{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl>{commissionSetup.isTeam && <p className="mt-3 text-xs leading-5 text-ink-mute dark:text-carbon-400">El pago al Team Leader se realiza por separado. Coordina con {commissionSetup.teamLeaderName ?? "tu Team Leader"} los datos de su cuenta.</p>}</section>
          <form onSubmit={submit} className="mt-4 space-y-4">{Object.entries(data).filter(([name]) => contactFieldIsVisible(name)).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}<div className="grid gap-3 sm:grid-cols-2">{requiredSlots.map((slot) => { const label = slot === "payment" ? "Comprobante del pago de comisión" : slot === "office" ? "Comprobante del pago a la oficina" : "Comprobante del pago al Team Leader"; const amountDue = slot === "payment" ? commissionPreview?.commissionAmount : slot === "office" ? commissionPreview?.localOfficePayment : commissionPreview?.teamLeaderPayment; const progress = receiptProgress[slot]; return <div key={slot} className="rounded-xl border border-stone-200 p-3 dark:border-carbon-700"><label className="label" htmlFor={`closure-receipt-${slot}`}>{label}</label><span className="mb-2 block text-xs font-semibold text-gold-700 dark:text-gold-300">Monto: Bs {(amountDue ?? 0).toLocaleString("es-BO", { minimumFractionDigits: 2 })}</span><input id={`closure-receipt-${slot}`} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => void handleFile(slot, event.target.files?.[0])} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gold-600 file:px-3 file:py-2 file:font-semibold file:text-white"/><span className="mt-2 block text-[11px] text-ink-mute dark:text-carbon-400">{receipts[slot] ? `${receipts[slot]!.name} · ${(receipts[slot]!.size / 1024).toFixed(0)} KB optimizados` : "Imagen JPG, PNG o WebP; se optimiza antes de enviarla."}</span>{progress?.status === "processing" && <div className="mt-3" role="status" aria-live="polite"><div className="mb-1 flex justify-between text-[11px]"><span className="text-ink-mute dark:text-carbon-300">Preparando comprobante…</span><span className="font-semibold tabular-nums">{progress.value}%</span></div><div className="h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-carbon-700" role="progressbar" aria-label={`Preparación de ${label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.value}><div className="h-full rounded-full bg-gold-600 transition-[width] duration-200 dark:bg-gold-400" style={{ width: `${progress.value}%` }}/></div></div>}{progress?.status === "ready" && <p role="status" className="mt-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">Comprobante listo para registrar.</p>}{progress?.status === "error" && <p role="alert" className="mt-2 text-[11px] font-medium text-red-600 dark:text-red-300">No se pudo preparar la imagen. Selecciónala nuevamente.</p>}</div>; })}</div>{receiptError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{receiptError}</p>}
            <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost" onClick={() => setStep(steps.length - 1)}>Editar datos</button><button type="submit" disabled={!receiptsReady || receiptProcessing || pending || Boolean(state.ok)} className="btn inline-flex items-center gap-2 shadow-md shadow-gold-900/20">{pending ? "Registrando…" : "Registrar Cierre"}<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></button></div>{pending && <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-lg bg-gold-50 px-3 py-2 text-xs text-gold-900 dark:bg-gold-500/10 dark:text-gold-100"><span className="h-4 w-4 animate-spin rounded-full border-2 border-gold-700/25 border-t-gold-700 dark:border-gold-300/25 dark:border-t-gold-300" aria-hidden="true"/>Enviando el cierre y sus comprobantes…</div>}{state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{state.error}</p>}{state.ok && <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-emerald-700 dark:text-emerald-300"><span>{state.ok}</span><button type="button" onClick={() => router.push("/cierres")} className="btn-secondary">Ver mis cierres</button></div>}</form></div>}
        {step === -1 && <button type="button" onClick={() => setStep(0)} className="rounded-2xl rounded-tl-sm bg-white p-4 text-left text-sm font-semibold shadow-sm hover:ring-1 hover:ring-gold-300 dark:bg-carbon-800">Iniciar declaratoria <span aria-hidden="true">→</span></button>}
      </div>
      {step >= 0 && step < steps.length && <div className="border-t border-stone-200 p-3 dark:border-carbon-800"><div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs text-ink-mute dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-400"><span className="flex-1">{step === 0 && !lookupState.property ? "Busca el ID del inmueble para continuar…" : "Completa los datos para continuar…"}</span><span className="tabular-nums">{step + 1}/{steps.length}</span></div></div>}
    </section>
    <aside className="panel h-fit p-5"><h2 className="text-sm font-semibold">Pasos de la declaratoria</h2><ol className="mt-4 space-y-3">{steps.map((item, index) => <li key={item.title} className={`flex gap-3 text-xs ${step === index ? "font-semibold text-gold-700 dark:text-gold-300" : "text-ink-mute dark:text-carbon-400"}`}><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-stone-100 dark:bg-carbon-800">{index + 1}</span>{item.title}</li>)}</ol><p className="mt-5 border-t border-stone-200 pt-4 text-xs leading-5 text-ink-mute dark:border-carbon-800 dark:text-carbon-400">Adjunta los comprobantes solicitados. La aprobación queda a cargo del administrador de tu oficina.</p></aside>
    {confirmationOpen && <ModalViewport className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="closure-success-title" aria-describedby="closure-success-description" className="w-full max-w-md rounded-2xl border border-gold-300/60 bg-white p-6 shadow-2xl dark:border-gold-500/30 dark:bg-carbon-900"><div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-7 w-7"><path strokeLinecap="round" strokeLinejoin="round" d="m5 12 4 4L19 6"/></svg></div><h2 id="closure-success-title" className="mt-4 text-center text-lg font-semibold">Cierre registrado correctamente</h2><p id="closure-success-description" className="mt-2 text-center text-sm text-ink-mute dark:text-carbon-300">Tu declaratoria y los comprobantes se enviaron a revisión de tu oficina.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><button type="button" onClick={() => setConfirmationOpen(false)} className="btn-secondary">Cerrar</button><button type="button" onClick={() => router.push("/cierres")} className="btn inline-flex items-center gap-2 shadow-md shadow-gold-900/20">Ver mis cierres<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></button></div></section></ModalViewport>}
  </div>;
}
