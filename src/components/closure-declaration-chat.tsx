"use client";

import { useState } from "react";
import { useFormState } from "react-dom";
import type { FormState } from "@/app/actions";
import { lookupC21PropertyAction, submitClosureDeclaration } from "@/app/actions";
import { CorporateSelect, type CorporateSelectOption } from "@/components/corporate-select";
import { calculateClosureCommission } from "@/lib/closure-commission";
import type { ClosureCategory } from "@/lib/closure-settings";

type AdvisorOption = { username: string; name: string };
type Data = Record<string, string>;
const steps = [
  { title: "Identifiquemos el inmueble", text: "Comparte el identificador. Buscaremos los datos publicados en C21 y completaremos el formulario.", fields: [{ name: "propertyId", label: "ID del inmueble", placeholder: "Ej.: 132404" }, { name: "propertyType", label: "Tipo de inmueble", placeholder: "Se completa al buscar el ID" }, { name: "propertyAddress", label: "Dirección", placeholder: "Calle, zona y referencia" }, { name: "propertyTitle", label: "Título del inmueble (opcional)", placeholder: "Casa en zona norte" }, { name: "propertyUrl", label: "Enlace de publicación (opcional)", placeholder: "https://…" }] },
  { title: "¿Cómo se registró la operación?", text: "La operación se completa desde la publicación de C21. Puedes corregirla si el registro no coincide.", fields: [{ name: "closingDate", label: "Fecha del cierre", type: "date" }, { name: "transactionType", label: "Tipo de transacción", type: "select", options: ["VENTA", "ALQUILER", "ANTICRÉTICO"] }, { name: "registrationRole", label: "Tu rol", type: "select", options: ["CAPTADOR", "COLOCADOR", "AMBOS"] }] },
  { title: "Asesores participantes", text: "Selecciona a las personas que participaron en la captación y colocación.", fields: [{ name: "captadorUsername", label: "Asesor captador", type: "advisor" }, { name: "colocadorUsername", label: "Asesor colocador", type: "advisor" }] },
  { title: "Datos de la transacción", text: "Registra el monto y el tipo de cambio usado para esta operación.", fields: [{ name: "transactionAmount", label: "Monto de la transacción", type: "number", placeholder: "0.00" }, { name: "exchangeRate", label: "Tipo de cambio", type: "number", placeholder: "Ej.: 6.96" }, { name: "exclusive", label: "¿La operación fue exclusiva?", type: "select", options: ["si", "no"] }] },
  { title: "Propietario y cliente", text: "Añade los nombres y teléfonos para completar la declaratoria.", fields: [{ name: "ownerName", label: "Nombre del propietario", placeholder: "Nombre completo" }, { name: "ownerPhone", label: "Teléfono del propietario", type: "tel", placeholder: "+591 …" }, { name: "clientName", label: "Nombre del cliente", placeholder: "Nombre completo" }, { name: "clientPhone", label: "Teléfono del cliente", type: "tel", placeholder: "+591 …" }] },
] as const;

export function ClosureDeclarationChat({ advisors, currentUsername, commissionSetup }: { advisors: AdvisorOption[]; currentUsername: string; commissionSetup: { nationalPercent: number; category: ClosureCategory; isTeam: boolean; teamName?: string; teamLeaderName?: string } }) {
  const [step, setStep] = useState(-1);
  const [data, setData] = useState<Data>({ captadorUsername: currentUsername, colocadorUsername: currentUsername, closingDate: new Date().toISOString().slice(0, 10), transactionType: "VENTA", registrationRole: "CAPTADOR", exchangeRate: "6.96", exclusive: "no" });
  const [state, action] = useFormState<FormState, FormData>(submitClosureDeclaration, {});
  const [lookupState, setLookupState] = useState<{ loading: boolean; message?: string; error?: boolean }>({ loading: false });
  const current = steps[step];
  const setValue = (name: string, value: string) => setData((previous) => ({ ...previous, [name]: value }));
  const optionalFields = ["propertyType", "propertyTitle", "propertyUrl"];
  const canContinue = current?.fields.every((field) => optionalFields.includes(field.name) || Boolean(data[field.name]?.trim()));
  const amount = Number(data.transactionAmount ?? 0);
  const commissionPreview = amount > 0 ? calculateClosureCommission({ amount, transactionType: (data.transactionType ?? "VENTA") as "VENTA" | "ALQUILER" | "ANTICRÉTICO", sameAdvisor: data.captadorUsername === data.colocadorUsername, nationalPercent: commissionSetup.nationalPercent, category: commissionSetup.category, isTeam: commissionSetup.isTeam }) : null;
  const searchProperty = async () => {
    setLookupState({ loading: true });
    const result = await lookupC21PropertyAction(data.propertyId ?? "");
    if (result.error || !result.property) {
      setLookupState({ loading: false, error: true, message: result.error ?? "No se pudo consultar el inmueble." });
      return;
    }
    setData((previous) => ({
      ...previous,
      propertyId: result.property.id,
      propertyAddress: result.property.direccion ?? previous.propertyAddress ?? "",
      propertyType: result.property.tipoInmueble ?? previous.propertyType ?? "",
      propertyTitle: result.property.titulo,
      propertyUrl: result.property.url,
      ...(result.property.tipoOperacion ? { transactionType: result.property.tipoOperacion } : {}),
    }));
    setLookupState({ loading: false, message: `Propiedad encontrada: ${result.property.titulo}${result.property.tipoInmueble ? ` · ${result.property.tipoInmueble}` : ""}${result.property.tipoOperacion ? ` · ${result.property.tipoOperacion}` : ""}` });
  };
  const renderField = (field: (typeof steps)[number]["fields"][number]) => {
    const selectOptions: CorporateSelectOption[] = "type" in field && field.type === "select"
      ? field.options.map((option) => ({ value: option, label: option === "si" ? "Sí" : option === "no" ? "No" : option }))
      : "type" in field && field.type === "advisor"
        ? advisors.map((advisor) => ({ value: advisor.username, label: advisor.name }))
        : [];
    const input = "type" in field && (field.type === "select" || field.type === "advisor")
      ? <CorporateSelect id={`closure-${field.name}`} options={selectOptions} value={data[field.name] ?? ""} placeholder="Selecciona…" searchable={field.type === "advisor"} searchPlaceholder="Buscar asesor…" onValueChange={(value) => setValue(field.name, value)} />
      : <input className="input" type={"type" in field ? field.type : "text"} placeholder={"placeholder" in field ? field.placeholder : undefined} value={data[field.name] ?? ""} onChange={(event) => { setValue(field.name, event.target.value); if (field.name === "propertyId") setLookupState({ loading: false }); }} />;
    return <label key={field.name} className="min-w-0"><span className="label">{field.label}</span>{field.name === "propertyId" ? <><div className="flex min-w-0 gap-2">{input}<button type="button" onClick={searchProperty} disabled={lookupState.loading || !/^\d{3,12}$/.test(data.propertyId ?? "")} className="btn-primary shrink-0 px-3">{lookupState.loading ? "Buscando…" : "Buscar"}</button></div><p className={`mt-1 text-xs ${lookupState.error ? "text-red-600 dark:text-red-300" : "text-ink-mute dark:text-carbon-400"}`} role={lookupState.error ? "alert" : "status"}>{lookupState.message ?? "Busca el ID en el portal de C21 para completar inmueble, operación, dirección, título y enlace."}</p></> : input}</label>;
  };

  return <div className="mx-auto grid min-w-0 max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
    <section className="panel flex min-h-[620px] min-w-0 flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-stone-200 p-4 dark:border-carbon-800"><span className="grid h-10 w-10 place-items-center rounded-full bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">C21</span><div><h2 className="text-sm font-semibold">Declaratoria de cierre</h2><p className="text-xs text-ink-mute dark:text-carbon-400">Asistente de tu oficina</p></div><span className="ml-auto rounded-full bg-emerald-50 px-2 py-1 text-[10px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Borrador local</span></div>
      <div className="flex-1 space-y-5 overflow-y-auto bg-stone-50/70 p-4 sm:p-6 dark:bg-carbon-950/40">
        <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm leading-6">Hola. Te guiaré para registrar el cierre. La declaratoria se enviará al administrador de tu oficina para su revisión.</p></div>
        {step >= 0 && <><div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-gold-600 p-4 text-white shadow-sm"><p className="text-sm">Quiero declarar un cierre.</p></div><div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm font-semibold">{current?.title}</p><p className="mt-1 text-xs leading-5 text-ink-mute dark:text-carbon-400">{current?.text}</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{current?.fields.map(renderField)}</div><div className="mt-4 flex justify-between gap-2"><button type="button" onClick={() => setStep((value) => Math.max(0, value - 1))} className="btn-ghost">Atrás</button>{step < steps.length - 1 ? <button type="button" disabled={!canContinue} onClick={() => setStep((value) => value + 1)} className="btn-primary">Continuar</button> : <button type="button" onClick={() => setStep(steps.length)} className="btn-primary">Revisar declaratoria</button>}</div></div></>}
        {step === steps.length && <div className="max-w-[95%] rounded-2xl rounded-tl-sm bg-white p-4 shadow-sm dark:bg-carbon-800"><p className="text-sm font-semibold">Revisa tus datos antes de enviar</p><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">{Object.entries(data).map(([name, value]) => <div key={name} className="rounded-lg bg-stone-50 p-2 dark:bg-carbon-900"><dt className="text-ink-mute dark:text-carbon-400">{{ captadorUsername: "Asesor captador", colocadorUsername: "Asesor colocador", closingDate: "Fecha del cierre", transactionType: "Tipo de operación", registrationRole: "Rol de registro", exchangeRate: "Tipo de cambio", exclusive: "Exclusividad", propertyId: "ID del inmueble", propertyAddress: "Dirección", propertyType: "Tipo de inmueble", propertyTitle: "Título del inmueble", propertyUrl: "Publicación", transactionAmount: "Monto de la transacción", ownerName: "Propietario", ownerPhone: "Teléfono del propietario", clientName: "Cliente", clientPhone: "Teléfono del cliente" }[name] ?? name}</dt><dd className="mt-1 break-words font-medium">{name.toLowerCase().includes("username") ? advisors.find((advisor) => advisor.username === value)?.name ?? value : value}</dd></div>)}</dl>
          {commissionPreview && <section className="mt-4 rounded-xl border border-gold-200 bg-gold-50/60 p-4 dark:border-gold-500/20 dark:bg-gold-500/5"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-semibold">Cálculo estimado de comisión</h3><p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Categoría {commissionSetup.category.name}{commissionSetup.isTeam ? ` · Team ${commissionSetup.teamName ?? ""}` : " · Individual"}</p></div><p className="text-lg font-semibold">Bs {commissionPreview.commissionAmount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</p></div><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-ink-mute dark:text-carbon-400">Base de comisión ({commissionPreview.commissionBasePercent}%)</dt><dd className="font-medium">Bs {commissionPreview.commissionBaseAmount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Pago estimado al asesor</dt><dd className="font-medium">Bs {commissionPreview.advisorPayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Oficina nacional</dt><dd className="font-medium">Bs {commissionPreview.nationalOfficePayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div><div><dt className="text-ink-mute dark:text-carbon-400">Oficina local / Team</dt><dd className="font-medium">Bs {commissionPreview.localOfficePayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div>{commissionSetup.isTeam && <div><dt className="text-ink-mute dark:text-carbon-400">Team Leader · {commissionSetup.teamLeaderName ?? "sin asignar"}</dt><dd className="font-medium">Bs {commissionPreview.teamLeaderPayment.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</dd></div>}</dl><p className="mt-3 text-[11px] text-ink-mute dark:text-carbon-400">El servidor vuelve a calcular los importes al registrar el cierre usando la configuración vigente de la oficina.</p></section>}
          <form action={action} className="mt-4 flex flex-wrap gap-2">{Object.entries(data).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}<button type="button" className="btn-ghost" onClick={() => setStep(steps.length - 1)}>Editar datos</button><button type="submit" className="btn-primary">Enviar a revisión</button></form>{state.error && <p role="alert" className="mt-3 text-sm text-red-600">{state.error}</p>}{state.ok && <p role="status" className="mt-3 text-sm text-emerald-700">{state.ok}</p>}</div>}
        {step === -1 && <button type="button" onClick={() => setStep(0)} className="rounded-2xl rounded-tl-sm bg-white p-4 text-left text-sm font-medium shadow-sm hover:ring-1 hover:ring-gold-300 dark:bg-carbon-800">Iniciar declaratoria <span aria-hidden="true">→</span></button>}
      </div>
      {step >= 0 && step < steps.length && <div className="border-t border-stone-200 p-3 dark:border-carbon-800"><div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs text-ink-mute dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-400"><span className="flex-1">Completa los datos para continuar…</span><span className="tabular-nums">{step + 1}/{steps.length}</span></div></div>}
    </section>
    <aside className="panel h-fit p-5"><h2 className="text-sm font-semibold">Pasos de la declaratoria</h2><ol className="mt-4 space-y-3">{steps.map((item, index) => <li key={item.title} className={`flex gap-3 text-xs ${step === index ? "font-semibold text-gold-700 dark:text-gold-300" : "text-ink-mute dark:text-carbon-400"}`}><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-stone-100 dark:bg-carbon-800">{index + 1}</span>{item.title}</li>)}</ol><p className="mt-5 border-t border-stone-200 pt-4 text-xs leading-5 text-ink-mute dark:border-carbon-800 dark:text-carbon-400">Los comprobantes de pago y las reglas de comisión se incorporarán en las siguientes etapas. La verificación financiera está bloqueada hasta entonces.</p></aside>
  </div>;
}
