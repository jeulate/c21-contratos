"use client";

import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import type { FormState } from "@/app/actions";
import { lookupC21PropertyAction, submitClosureDeclaration } from "@/app/actions";
import { CorporateSelect, type CorporateSelectOption } from "@/components/corporate-select";
import { calculateClosureCommission } from "@/lib/closure-commission";
import { compressBrowserImageToWebp } from "@/lib/compress-browser-image";
import type { ClosureCategory } from "@/lib/closure-settings";
import type { PropiedadC21 } from "@/lib/services/propiedades-c21";

type AdvisorOption = { username: string; name: string };
type Data = Record<string, string>;
type ReceiptSlot = "payment" | "office" | "teamLeader";
type ReceiptFiles = Partial<Record<ReceiptSlot, File>>;
type Field = { name: string; label: string; placeholder?: string; type?: "text" | "date" | "number" | "tel" | "select" | "advisor"; options?: readonly string[] };

const steps: { title: string; text: string; fields: Field[] }[] = [
  { title: "Identifiquemos el inmueble", text: "Escribe el ID de la publicación para consultar y recuperar sus datos oficiales de C21.", fields: [{ name: "propertyId", label: "ID del inmueble", placeholder: "Ej.: 132404" }] },
  { title: "¿Cómo se registró la operación?", text: "Indica la fecha del cierre y el rol con el que participaste.", fields: [{ name: "closingDate", label: "Fecha del cierre", type: "date" }, { name: "transactionType", label: "Tipo de operación", type: "select", options: ["VENTA", "ALQUILER", "ANTICRÉTICO"] }, { name: "registrationRole", label: "Tu rol", type: "select", options: ["CAPTADOR", "COLOCADOR", "AMBOS"] }] },
  { title: "Asesores participantes", text: "Selecciona a las personas que participaron en la captación y colocación.", fields: [{ name: "captadorUsername", label: "Asesor captador", type: "advisor" }, { name: "colocadorUsername", label: "Asesor colocador", type: "advisor" }] },
  { title: "Datos de la transacción", text: "Registra el monto de la operación y el tipo de cambio aplicado.", fields: [{ name: "transactionAmount", label: "Monto de la transacción", type: "number", placeholder: "0.00" }, { name: "exchangeRate", label: "Tipo de cambio", type: "number", placeholder: "Ej.: 6.96" }, { name: "exclusive", label: "¿La operación fue exclusiva?", type: "select", options: ["si", "no"] }] },
  { title: "Propietario y cliente", text: "Añade los nombres y teléfonos para completar la declaratoria.", fields: [{ name: "ownerName", label: "Nombre del propietario", placeholder: "Nombre completo" }, { name: "ownerPhone", label: "Teléfono del propietario", type: "tel", placeholder: "+591 …" }, { name: "clientName", label: "Nombre del cliente", placeholder: "Nombre completo" }, { name: "clientPhone", label: "Teléfono del cliente", type: "tel", placeholder: "+591 …" }] },
];

const propertyLabels: Record<string, string> = { propertyId: "ID de C21", propertyTitle: "Título", propertyAddress: "Dirección", propertyType: "Tipo de inmueble", transactionType: "Operación", propertyUrl: "Publicación" };

export function ClosureDeclarationChat({ advisors, currentUsername, commissionSetup, commissionAccount }: {
  advisors: AdvisorOption[];
  currentUsername: string;
  commissionSetup: { nationalPercent: number; category: ClosureCategory; isTeam: boolean; teamName?: string; teamLeaderName?: string };
  commissionAccount: { bank: string; account: string; holder: string; taxId: string };
}) {
  const [step, setStep] = useState(-1);
  const [data, setData] = useState<Data>({ captadorUsername: currentUsername, colocadorUsername: currentUsername, closingDate: new Date().toISOString().slice(0, 10), transactionType: "VENTA", registrationRole: "CAPTADOR", exchangeRate: "6.96", exclusive: "no" });
  const [lookupState, setLookupState] = useState<{ loading: boolean; message?: string; error?: boolean; property?: PropiedadC21 }>({ loading: false });
  const [receipts, setReceipts] = useState<ReceiptFiles>({});
  const [receiptError, setReceiptError] = useState("");
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const current = steps[step];
  const setValue = (name: string, value: string) => setData((previous) => ({ ...previous, [name]: value }));
  const canContinue = current?.fields.every((field) => Boolean(data[field.name]?.trim())) && (step !== 0 || Boolean(lookupState.property));
  const amount = Number(data.transactionAmount ?? 0);
  const commissionPreview = amount > 0 ? calculateClosureCommission({ amount, transactionType: (data.transactionType ?? "VENTA") as "VENTA" | "ALQUILER" | "ANTICRÉTICO", sameAdvisor: data.captadorUsername === data.colocadorUsername, nationalPercent: commissionSetup.nationalPercent, category: commissionSetup.category, isTeam: commissionSetup.isTeam }) : null;
  const requiredSlots: ReceiptSlot[] = commissionSetup.isTeam ? ["office", "teamLeader"] : ["payment"];
  const receiptsReady = requiredSlots.every((slot) => receipts[slot]);

  const searchProperty = async () => {
    setLookupState({ loading: true });
    const result = await lookupC21PropertyAction(data.propertyId ?? "");
    if (result.error || !result.property) {
      setLookupState({ loading: false, error: true, message: result.error ?? "No se pudo consultar el inmueble." });
      return;
    }
    setData((previous) => ({ ...previous, propertyId: result.property.id, propertyAddress: result.property.direccion ?? "Dirección no publicada en C21", propertyType: result.property.tipoInmueble ?? "No especificado", propertyTitle: result.property.titulo, propertyUrl: result.property.url, ...(result.property.tipoOperacion ? { transactionType: result.property.tipoOperacion } : {}) }));
    setLookupState({ loading: false, property: result.property, message: "Publicación localizada. Los datos mostrados se recuperaron de C21 y no se pueden editar." });
  };

  const handleFile = async (slot: ReceiptSlot, file?: File) => {
    if (!file) return;
    setReceiptError("");
    try {
      const compressed = await compressBrowserImageToWebp(file);
      setReceipts((previous) => ({ ...previous, [slot]: compressed }));
    } catch (error) {
      setReceiptError(error instanceof Error ? error.message : "No se pudo preparar el comprobante.");
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setState({});
    const formData = new FormData(event.currentTarget);
    for (const slot of requiredSlots) {
      const key = slot === "payment" ? "paymentReceipt" : slot === "office" ? "officeReceipt" : "teamLeaderReceipt";
      if (receipts[slot]) formData.set(key, receipts[slot]!);
    }
    startTransition(async () => {
      const result = await submitClosureDeclaration({}, formData);
      setState(result);
      if (result.ok) setReceipts({});
    });
  };

  const renderField = (field: Field) => {
    const selectOptions: CorporateSelectOption[] = field.type === "select"
      ? (field.options ?? []).map((option) => ({ value: option, label: option === "si" ? "Sí" : option === "no" ? "No" : option }))
      : field.type === "advisor" ? advisors.map((advisor) => ({ value: advisor.username, label: advisor.name })) : [];
    const input = field.type === "select" || field.type === "advisor"
      ? <CorporateSelect id={`closure-${field.name}`} options={selectOptions} value={data[field.name] ?? ""} placeholder="Selecciona…" searchable={field.type === "advisor"} searchPlaceholder="Buscar asesor…" onValueChange={(value) => setValue(field.name, value)} />
      : <input className="input" type={field.type ?? "text"} placeholder={field.placeholder} value={data[field.name] ?? ""} onChange={(event) => { setValue(field.name, event.target.value); if (field.name === "propertyId") { setLookupState({ loading: false }); setData((previous) => ({ ...previous, propertyId: event.target.value, propertyAddress: "", propertyType: "", propertyTitle: "", propertyUrl: "" })); } }} />;
    if (field.name === "transactionType" && lookupState.property?.tipoOperacion) return <div key={field.name}><span className="label">{field.label}</span><p className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm font-medium dark:border-carbon-700 dark:bg-carbon-900">{lookupState.property.tipoOperacion} · dato de C21</p><input type="hidden" name="transactionType" value={lookupState.property.tipoOperacion} /></div>;
    return <label key={field.name} className="min-w-0"><span className="label">{field.label}</span>{input}</label>;
  };

  return <div className="mx-auto grid min-w-0 max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
    <section className="panel flex min-h-[620px] min-w-0 flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-stone-200 p-4 dark:border-carbon-800"><span className="grid h-10 w-10 place-items-center rounded-full bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">C21</span><div><h2 className="text-sm font-semibold">Declaratoria de cierre</h2><p className="text-xs text-ink-mute dark:text-carbon-400">Asistente de tu oficina</p></div><span className="ml-auto rounded-full bg-emerald-50 px-2 py-1 text-[10px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Borrador local</span></div>
      <div className="flex-1 space-y-5 overflow-y-auto bg-stone-50/70 p-4 sm:p-6 dark:bg-carbon-950/40">
        <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm leading-6">Hola. Te guiaré para registrar el cierre. La declaratoria se enviará al administrador de tu oficina para su revisión.</p></div>
        {step >= 0 && <><div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-gold-600 p-4 text-white shadow-sm"><p className="text-sm">Quiero declarar un cierre.</p></div><div className="max-w-[95%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm font-semibold">{current?.title}</p><p className="mt-1 text-xs leading-5 text-ink-mute dark:text-carbon-400">{current?.text}</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{current?.fields.map(renderField)}</div>
          {step === 0 && <>{lookupState.message && <p role={lookupState.error ? "alert" : "status"} className={`mt-3 text-xs ${lookupState.error ? "text-red-600 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`}>{lookupState.message}</p>}{lookupState.property && <div className="mt-4 rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><p className="text-sm font-semibold">Información recuperada del portal</p><dl className="mt-3 grid gap-2 sm:grid-cols-2">{Object.entries({ propertyId: data.propertyId, propertyTitle: data.propertyTitle, propertyAddress: data.propertyAddress, propertyType: data.propertyType, ...(lookupState.property.tipoOperacion ? { transactionType: lookupState.property.tipoOperacion } : {}), propertyUrl: data.propertyUrl }).map(([key, value]) => <div key={key} className="min-w-0 rounded-lg bg-white/70 p-2 dark:bg-carbon-900/70"><dt className="text-[11px] text-ink-mute dark:text-carbon-400">{propertyLabels[key]}</dt><dd className="mt-1 break-words text-xs font-medium">{value || "No informado"}</dd></div>)}</dl></div>}</>}
          <div className="mt-4 flex flex-wrap justify-between gap-2">{step > 0 ? <button type="button" onClick={() => setStep((value) => Math.max(0, value - 1))} className="btn-ghost">Atrás</button> : <span /> }<div className="flex gap-2">{step === 0 && <button type="button" onClick={searchProperty} disabled={lookupState.loading || !/^\d{3,12}$/.test(data.propertyId ?? "")} className="btn-primary">{lookupState.loading ? "Buscando…" : "Buscar inmueble"}</button>}{step < steps.length - 1 && (step !== 0 || lookupState.property) ? <button type="button" disabled={!canContinue} onClick={() => setStep((value) => value + 1)} className="btn-primary">Continuar</button> : step === steps.length - 1 ? <button type="button" onClick={() => setStep(steps.length)} className="btn-primary">Revisar declaratoria</button> : null}</div></div></div></>}
        {step === steps.length && <div className="max-w-[95%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm font-semibold">Revisa tus datos antes de enviar</p><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{Object.entries(data).map(([name, value]) => <div key={name} className="rounded-lg bg-stone-50 p-2 dark:bg-carbon-900"><dt className="text-ink-mute dark:text-carbon-400">{({ captadorUsername: "Asesor captador", colocadorUsername: "Asesor colocador", closingDate: "Fecha del cierre", transactionType: "Tipo de operación", registrationRole: "Rol de registro", exchangeRate: "Tipo de cambio", exclusive: "Exclusividad", propertyId: "ID del inmueble", propertyAddress: "Dirección", propertyType: "Tipo de inmueble", propertyTitle: "Título del inmueble", propertyUrl: "Publicación", transactionAmount: "Monto de la transacción", ownerName: "Propietario", ownerPhone: "Teléfono del propietario", clientName: "Cliente", clientPhone: "Teléfono del cliente" } as Record<string, string>)[name] ?? name}</dt><dd className="mt-1 break-words font-medium">{name.toLowerCase().includes("username") ? advisors.find((advisor) => advisor.username === value)?.name ?? value : value}</dd></div>)}</dl>
          {commissionPreview && <section className="mt-4 rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold">Comisión y pagos estimados</h3><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Categoría {commissionSetup.category.name}{commissionSetup.isTeam ? ` · Team ${commissionSetup.teamName ?? ""}` : " · Individual"}</p></div><p className="text-lg font-semibold">Bs {commissionPreview.commissionAmount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</p></div><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-ink-mute dark:text-carbon-400">Base de comisión ({commissionPreview.commissionBasePercent}%)</dt><dd className="font-medium">Bs {commissionPreview.commissionBaseAmount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Pago estimado al asesor</dt><dd className="font-medium">Bs {commissionPreview.advisorPayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Oficina nacional</dt><dd className="font-medium">Bs {commissionPreview.nationalOfficePayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Pago a oficina</dt><dd className="font-medium">Bs {commissionPreview.localOfficePayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div>{commissionSetup.isTeam && <div><dt className="text-ink-mute dark:text-carbon-400">Pago al Team Leader · {commissionSetup.teamLeaderName ?? "sin asignar"}</dt><dd className="font-medium">Bs {commissionPreview.teamLeaderPayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div>}</dl><p className="mt-3 text-[11px] text-ink-mute dark:text-carbon-400">Los importes se vuelven a calcular en el servidor con la configuración vigente de tu oficina.</p></section>}
          <section className="mt-4 rounded-xl border border-stone-200 p-4 dark:border-carbon-700"><h3 className="text-sm font-semibold">Cuenta para el depósito a la oficina</h3><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{[["Banco", commissionAccount.bank], ["Cuenta", commissionAccount.account], ["Titular", commissionAccount.holder], ["NIT/CI", commissionAccount.taxId]].map(([label, value]) => <div key={label}><dt className="text-ink-mute dark:text-carbon-400">{label}</dt><dd className="font-medium">{value}</dd></div>)}</dl>{commissionSetup.isTeam && <p className="mt-3 text-xs leading-5 text-ink-mute dark:text-carbon-400">El pago al Team Leader se realiza por separado. Coordina con {commissionSetup.teamLeaderName ?? "tu Team Leader"} los datos de su cuenta.</p>}</section>
          <form onSubmit={submit} className="mt-4 space-y-4">{Object.entries(data).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}<div className="grid gap-3 sm:grid-cols-2">{requiredSlots.map((slot) => { const label = slot === "payment" ? "Comprobante del pago de comisión" : slot === "office" ? "Comprobante del pago a la oficina" : "Comprobante del pago al Team Leader"; const amountDue = slot === "payment" ? commissionPreview?.commissionAmount : slot === "office" ? commissionPreview?.localOfficePayment : commissionPreview?.teamLeaderPayment; return <label key={slot} className="rounded-xl border border-stone-200 p-3 dark:border-carbon-700"><span className="label">{label}</span><span className="mb-2 block text-xs font-semibold text-gold-700 dark:text-gold-300">Monto: Bs {(amountDue ?? 0).toLocaleString("es-BO", { minimumFractionDigits: 2 })}</span><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => void handleFile(slot, event.target.files?.[0])} className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-gold-600 file:px-3 file:py-2 file:font-semibold file:text-white"/><span className="mt-2 block text-[11px] text-ink-mute dark:text-carbon-400">{receipts[slot] ? `${receipts[slot]!.name} · ${(receipts[slot]!.size / 1024).toFixed(0)} KB` : "Imagen JPG, PNG o WebP; se optimiza desde el navegador."}</span></label>; })}</div>{receiptError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{receiptError}</p>}
            <div className="flex flex-wrap gap-2"><button type="button" className="btn-ghost" onClick={() => setStep(steps.length - 1)}>Editar datos</button><button type="submit" disabled={!receiptsReady || pending || Boolean(state.ok)} className="btn-primary">{pending ? "Enviando…" : "Enviar a revisión"}</button></div>{state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{state.error}</p>}{state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}</form></div>}
        {step === -1 && <button type="button" onClick={() => setStep(0)} className="rounded-2xl rounded-tl-sm bg-white p-4 text-left text-sm font-semibold shadow-sm hover:ring-1 hover:ring-gold-300 dark:bg-carbon-800">Iniciar declaratoria <span aria-hidden="true">→</span></button>}
      </div>
      {step >= 0 && step < steps.length && <div className="border-t border-stone-200 p-3 dark:border-carbon-800"><div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs text-ink-mute dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-400"><span className="flex-1">{step === 0 && !lookupState.property ? "Busca el ID del inmueble para continuar…" : "Completa los datos para continuar…"}</span><span className="tabular-nums">{step + 1}/{steps.length}</span></div></div>}
    </section>
    <aside className="panel h-fit p-5"><h2 className="text-sm font-semibold">Pasos de la declaratoria</h2><ol className="mt-4 space-y-3">{steps.map((item, index) => <li key={item.title} className={`flex gap-3 text-xs ${step === index ? "font-semibold text-gold-700 dark:text-gold-300" : "text-ink-mute dark:text-carbon-400"}`}><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-stone-100 dark:bg-carbon-800">{index + 1}</span>{item.title}</li>)}</ol><p className="mt-5 border-t border-stone-200 pt-4 text-xs leading-5 text-ink-mute dark:border-carbon-800 dark:text-carbon-400">Adjunta los comprobantes solicitados. La aprobación queda a cargo del administrador de tu oficina.</p></aside>
  </div>;
}
