"use server";

import { readHeaderNotification } from "@/lib/header-notifications";

import { initialOwnerDocumentType, isOwnerDocumentType, validOwnerDocument } from "@/lib/owner-documents";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession, requirePlatformAdmin, isStaff, canReviewContracts, withSessionTenant } from "@/lib/auth";
import { COOKIE, signLegalOffice, signSession, Role } from "@/lib/session";
import { getLegalOfficeIds, isEligibleLegalAccount, LEGAL_OFFICE_COOKIE, saveLegalOfficeAccess } from "@/lib/legal-office-access";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/session-timeout";
import { AdvisorProfile, checkPassword, createUser, getUser, listUsers, patchUser, recordUserLogin } from "@/lib/users";
import { ADVISOR_DOCUMENT_TYPES, initialAdvisorDocumentType, hasValidAdvisorIdentity, normalizeAdvisorIdentityNumber } from "@/lib/advisor-documents";
import { isAdvisorProfileComplete } from "@/lib/advisor-profile";
import { CONTRACT_TYPES, TEMPLATE_CONTRACT_TYPES, isTemplateBasedContract, STATES } from "@/lib/contract-types";
import { getEnabledContractTypeIds, setEnabledContractTypeIds } from "@/lib/contract-availability";
import { changeContractState, ContractInput, createContract, getContract, isSignedEvidenceSubmissionLocked, listContracts, markAdvisorReviewNotificationAsRead, markSignedContractNotificationAsRead, needsSignedEvidence, sendSignedEvidenceReminder, submitSignedContractEvidence, updateContract, validateAdditionalOwners, validateExtras } from "@/lib/contracts";
import { activateTemplateVersion, createTemplateVersion, deleteTemplateVersion, getActiveTemplate, getTemplateVersion, listTemplateVersions } from "@/lib/contract-templates";
import { canChooseContractCurrency, deleteCurrencyDefinition, getAdvisorCurrencyChangeAllowed, getContractCurrency, getCurrencyCatalog, getCurrencyDefinition, setAdvisorCurrencyChangeAllowed, setContractCurrency, setCurrencyDefinition } from "@/lib/contract-currencies";
import { getContractFormOptions, setContractFormOptions } from "@/lib/contract-form-options";
import { setContractPrintSettings } from "@/lib/contract-print-settings";
import { getContractCommissionForType, setContractCommissionSettings } from "@/lib/contract-commission-settings";
import { setDashboardExchangeRate } from "@/lib/dashboard-settings";
import { isContractValidityUnit, validityInWords } from "@/lib/contract-validity";
import type { ContractFormOptions, CountryCallingCode } from "@/lib/contract-form-option-defaults";
import { validateHtmlTemplateMarkers } from "@/lib/contract-html-document";
import { deleteContractEvidenceFile, deleteSignedContractEvidenceFile, finalizeStagedContractEvidence, isEvidenceIdentifier, MIN_CONTRACT_EVIDENCE_FILES, MAX_CONTRACT_EVIDENCE_IMAGES, removeContractEvidenceFiles, readAdvisorProfilePhoto, saveClosureReceipt, deleteClosureReceipt, MAX_CONTRACT_EVIDENCE_BYTES } from "@/lib/contract-evidence";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import InspectModule from "docxtemplater/js/inspect-module.js";
import { createOffice, ensureOfficeTenancyInitialized, getOffice, isOfficeAccessActive, isPlatformAdminUsername, listOffices, renameOffice, setOfficeClosuresEnabled, updateOfficeSubscription } from "@/lib/offices";
import { runWithTenantContext } from "@/lib/redis";
import { createClosure, getClosure, markClosureReviewNotificationAsRead, resubmitObservedClosure as saveObservedClosureCorrection, updateClosureContactDetails, updateClosureStatus, type Closure, type ClosureEvidence, type ClosureStatus } from "@/lib/closures";
import { calculateClosureCommission } from "@/lib/closure-commission";
import { getClosureSettings, isClosureSetupComplete, saveClosureSettings, type ClosureOfficeSettings } from "@/lib/closure-settings";
import { buscarPropiedadPorId } from "@/lib/services/propiedades-c21";

export type FormState = { error?: string; ok?: string; revision?: string };
function isRealISODate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
function isValidClosureReceipt(bytes: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === "image/webp") return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return false;
}

/* ---------- Sesión ---------- */
export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const username = String(fd.get("username") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  let user = await getUser(username);
  const ok = user?.active && (await checkPassword(user, password));
  if (!user || !ok) return { error: "Usuario o contraseña incorrectos" };
  await ensureOfficeTenancyInitialized();
  user = await getUser(username);
  if (!user?.active) return { error: "Usuario o contraseña incorrectos" };
  const office = user.officeId ? await getOffice(user.officeId) : null;
  const platformAdmin = isPlatformAdminUsername(user.username) || user.platformAdmin === true;
  if (!office || (!platformAdmin && !isOfficeAccessActive(office))) return { error: "El acceso de esta oficina está suspendido. Contacta a Administración." };
  try {
    user = await recordUserLogin(user.username);
  } catch (error) {
    console.error("No se pudo registrar la actividad de inicio de sesión.", error);
  }
  const cookieStore = await cookies();
  cookieStore.delete(LEGAL_OFFICE_COOKIE);
  cookieStore.set(COOKIE, await signSession({ username: user.username, name: user.name, role: user.role, officeId: office.id, platformAdmin }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  redirect("/dashboard");
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE);
  cookieStore.delete(LEGAL_OFFICE_COOKIE);
  redirect("/login");
}


export async function changeLegalOffice(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["legal"]);
  const user = await getUser(session.username);
  if (!user?.active || !user.officeId || !isEligibleLegalAccount(user)) return { error: "Tu cuenta no puede cambiar de oficina." };
  const officeId = String(fd.get("officeId") ?? "");
  if (officeId !== user.officeId && !(await getLegalOfficeIds(user)).includes(officeId)) {
    return { error: "No tienes acceso a esa oficina." };
  }
  if (!isOfficeAccessActive(await getOffice(officeId))) return { error: "La oficina ya no está activa." };
  const cookieStore = await cookies();
  if (officeId === user.officeId) {
    cookieStore.delete(LEGAL_OFFICE_COOKIE);
  } else {
    cookieStore.set(LEGAL_OFFICE_COOKIE, await signLegalOffice(user.username, officeId), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
  }
  redirect("/dashboard");
}

export async function updateLegalOfficeAccess(username: string, _: FormState, fd: FormData): Promise<FormState> {
  const admin = await requirePlatformAdmin();
  const user = await getUser(username);
  if (!user || !isEligibleLegalAccount(user)) return { error: "La cuenta seleccionada debe pertenecer a Legal." };
  const parsed = z.array(z.string().regex(/^[a-z0-9-]{3,80}$/)).safeParse(fd.getAll("officeIds"));
  if (!parsed.success) return { error: "Revisa las oficinas seleccionadas." };
  try {
    await saveLegalOfficeAccess(user, parsed.data, admin.username);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudieron guardar las oficinas." };
  }
  revalidatePath("/empresas");
  return { ok: "Asignación de oficinas guardada." };
}

export async function changeOwnPassword(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["asesor", "admin", "administrativo", "legal"]);
  return withSessionTenant(session, async () => {
    const parsed = z.object({
      currentPassword: z.string().min(1, "Escribe tu contraseña actual."),
      newPassword: z.string().min(8, "La nueva contraseña necesita al menos 8 caracteres.").max(128, "La contraseña supera el límite permitido."),
      confirmPassword: z.string().min(1, "Confirma la nueva contraseña."),
    }).safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la contraseña." };
    if (parsed.data.newPassword !== parsed.data.confirmPassword) return { error: "La confirmación no coincide con la nueva contraseña." };
    if (parsed.data.currentPassword === parsed.data.newPassword) return { error: "La nueva contraseña debe ser distinta a la actual." };

    const user = await getUser(session.username);
    if (!user?.officeId || !(await checkPassword(user, parsed.data.currentPassword))) return { error: "La contraseña actual es incorrecta." };
    const homeOfficeId = user.officeId;
    try {
      await runWithTenantContext(homeOfficeId, () => patchUser(session.username, { password: parsed.data.newPassword }));
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudo actualizar la contraseña." };
    }
    revalidatePath("/perfil");
    return { ok: "Tu contraseña se actualizó correctamente.", revision: Date.now().toString() };
  });
}

/* ---------- Contratos ---------- */
const contractSchema = z.object({
  tipo: z.enum(CONTRACT_TYPES.map((t) => t.id) as [string, ...string[]]),
  estado: z.enum(STATES.map((s) => s.id) as [string, ...string[]]),
  cliente: z.string().trim().min(2, "Indica el nombre del cliente"),
  clienteDoc: z.string().trim().default(""),
  propiedad: z.string().trim().min(3, "Indica la propiedad o dirección"),
  monto: z.coerce.number().min(0, "El monto no es válido"),
  moneda: z.string().regex(/^[A-Z]{3}$/, "Selecciona una divisa válida."),
  fecha: z.string().min(1, "Indica la fecha"),
  vigenciaCantidad: z.coerce.number().int("La vigencia debe expresarse en números enteros.").min(1, "La vigencia mínima es de una unidad.").max(36_500, "La vigencia supera el límite permitido."),
  vigenciaUnidad: z.enum(["dias", "meses", "años"]),
  comision: z.coerce.number().min(0).max(100),
  notas: z.string().trim().default(""),
});

export async function saveContract(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession();
  return withSessionTenant(session, async () => {
  if (session.role === "legal") return { error: "El área legal tiene acceso de revisión, no de edición de contratos." };
  const parsed = contractSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!id && !(await getEnabledContractTypeIds()).includes(parsed.data.tipo)) {
    return { error: "Este tipo de contrato no está habilitado para nuevas creaciones en tu oficina." };
  }
  const currentContract = id ? await getContract(id) : null;
  const configuredValidityUnits = (await getContractFormOptions()).validityUnits;
  if (!configuredValidityUnits.includes(parsed.data.vigenciaUnidad) && currentContract?.vigenciaUnidad !== parsed.data.vigenciaUnidad) {
    return { error: "Esta unidad de vigencia está deshabilitada. Selecciona una opción habilitada." };
  }
  if (isTemplateBasedContract(parsed.data.tipo) && !/^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]*$/u.test(parsed.data.cliente)) {
    return { error: "El nombre del propietario solo debe contener texto, espacios, apóstrofes, puntos o guiones." };
  }
  const primaryType = fd.get("owner1DocumentType");
  const secondaryType = fd.get("owner2DocumentType");
  if ((primaryType !== null && !isOwnerDocumentType(primaryType)) || (secondaryType !== null && !isOwnerDocumentType(secondaryType))) {
    return { error: "Selecciona un tipo de documento válido." };
  }
  const owner1DocumentType = initialOwnerDocumentType(primaryType, parsed.data.clienteDoc);
  if (isTemplateBasedContract(parsed.data.tipo) && !validOwnerDocument(parsed.data.clienteDoc, owner1DocumentType)) {
    return { error: "El documento del propietario principal no tiene el formato del tipo seleccionado." };
  }

  const extras: Record<string, string> = {};
  CONTRACT_TYPES.find((t) => t.id === parsed.data.tipo)?.extras.forEach((f) => {
    extras[f.key] = String(fd.get(`x_${f.key}`) ?? "").trim();
  });
  extras.owner1DocumentType = owner1DocumentType;
  if ("owner2IdentityNumber" in extras) {
    extras.owner2DocumentType = initialOwnerDocumentType(secondaryType, extras.owner2IdentityNumber);
  }
  if (owner1DocumentType !== "Pasaporte" && "owner1IssuedIn" in extras) extras.owner1IssuedIn = "";
  if (extras.owner2DocumentType !== "Pasaporte" && "owner2IssuedIn" in extras) extras.owner2IssuedIn = "";
  const extrasError = validateExtras(parsed.data.tipo, extras);
  if (extrasError) return { error: extrasError };

  let submittedAdditionalOwners: unknown;
  try {
    submittedAdditionalOwners = JSON.parse(String(fd.get("additionalOwnersJson") ?? "[]"));
  } catch {
    return { error: "No se pudo leer la lista de propietarios adicionales." };
  }
  const validatedAdditionalOwners = validateAdditionalOwners(submittedAdditionalOwners);
  if (validatedAdditionalOwners.error) return { error: validatedAdditionalOwners.error };

  let templateVersionId: string | undefined;
  const creator = await getUser(session.username);
  if (!id && !isAdvisorProfileComplete(creator?.advisorProfile)) {
    return { error: "Completa primero tu perfil para crear un contrato." };
  }
  if (isTemplateBasedContract(parsed.data.tipo)) {
    if (!isAdvisorProfileComplete(creator?.advisorProfile)) return { error: "Completa primero tu perfil personal para usar esta plantilla." };
    const activeTemplate = await getActiveTemplate(parsed.data.tipo);
    if (!activeTemplate) return { error: "Legal todavía no activó una plantilla Word para este tipo de contrato." };
    templateVersionId = activeTemplate.id;
  }

  const input: ContractInput = { ...parsed.data, vigenciaEnPalabras: validityInWords(parsed.data.vigenciaCantidad, parsed.data.vigenciaUnidad), extras, additionalOwners: isTemplateBasedContract(parsed.data.tipo) ? validatedAdditionalOwners.owners ?? [] : [] };
  if (id) {
    const current = currentContract;
    if (!current || (!isStaff(session) && current.asesor !== session.username)) return { error: "Sin permiso" };
    if (current.estado === "anulado") return { error: "Este contrato fue anulado y ya no se puede editar." };
    if (session.role === "asesor" && current.estado === "firmado") return { error: "Este contrato ya fue aprobado por Legal; no se puede modificar." };
    if (session.role === "asesor" && current.estado !== "observado") return { error: "Solo puedes editar el contrato cuando Legal o Administración lo haya observado." };
    let updatedEvidence: typeof current.evidencias;
    let removedEvidence: NonNullable<typeof current.evidencias> = [];
    let finalizedEvidence: NonNullable<typeof current.evidencias> = [];
    if (session.role === "asesor" && current.estado === "observado") {
      const existingEvidence = current.evidencias ?? [];
      let retainedIds: string[];
      let addedIds: string[];
      try {
        const retainedValue = JSON.parse(String(fd.get("retainedEvidenceIds") ?? JSON.stringify(existingEvidence.map((item) => item.id)))) as unknown;
        const addedValue = JSON.parse(String(fd.get("evidenceIds") ?? "[]")) as unknown;
        if (!Array.isArray(retainedValue) || retainedValue.some((value) => typeof value !== "string") || !Array.isArray(addedValue) || addedValue.some((value) => typeof value !== "string")) throw new Error();
        retainedIds = retainedValue;
        addedIds = addedValue;
      } catch {
        return { error: "No se pudo verificar la selección de imágenes. Vuelve a revisar los respaldos." };
      }
      const existingById = new Map(existingEvidence.map((item) => [item.id, item]));
      if (new Set(retainedIds).size !== retainedIds.length || retainedIds.some((evidenceId) => !existingById.has(evidenceId))) {
        return { error: "La selección de imágenes existentes no es válida. Recarga el contrato y vuelve a intentarlo." };
      }
      if (new Set(addedIds).size !== addedIds.length || addedIds.some((evidenceId) => !isEvidenceIdentifier(evidenceId) || existingById.has(evidenceId))) {
        return { error: "La lista de imágenes nuevas contiene identificadores inválidos." };
      }
      const totalEvidenceCount = retainedIds.length + addedIds.length;
      if (totalEvidenceCount < MIN_CONTRACT_EVIDENCE_FILES || totalEvidenceCount > MAX_CONTRACT_EVIDENCE_IMAGES) {
        return { error: `El contrato debe conservar entre ${MIN_CONTRACT_EVIDENCE_FILES} y ${MAX_CONTRACT_EVIDENCE_IMAGES} documentos de respaldo, entre imágenes y PDF.` };
      }
      removedEvidence = existingEvidence.filter((item) => !retainedIds.includes(item.id));
      const retainedEvidence = retainedIds.map((evidenceId) => existingById.get(evidenceId)!);
      if (addedIds.length) {
        const evidenceSessionId = String(fd.get("evidenceSessionId") ?? "");
        if (!isEvidenceIdentifier(evidenceSessionId)) return { error: "La sesión de carga de imágenes venció. Vuelve a cargarlas." };
        try {
          finalizedEvidence = await finalizeStagedContractEvidence(session.officeId!, session.username, evidenceSessionId, id, addedIds, {
            minFiles: Math.max(0, MIN_CONTRACT_EVIDENCE_FILES - retainedEvidence.length),
            maxImages: MAX_CONTRACT_EVIDENCE_IMAGES - retainedEvidence.length,
          });
        } catch (error) {
          return { error: error instanceof Error ? error.message : "No se pudieron asociar las imágenes nuevas al contrato." };
        }
        finalizedEvidence = finalizedEvidence.map((evidence) => ({ ...evidence, uploadedBy: session.username, uploadedByName: session.name }));
      }
      updatedEvidence = [...retainedEvidence, ...finalizedEvidence];
    }
    try {
      await updateContract(id, {
        ...input,
        comision: current.comision,
        moneda: current.moneda,
        monedaNombre: current.monedaNombre,
        monedaSingular: current.monedaSingular,
        monedaSimbolo: current.monedaSimbolo,
        ...(session.role === "asesor" ? { estado: current.estado } : {}),
      }, session.username, updatedEvidence ? { evidencias: updatedEvidence } : undefined);
    } catch (error) {
      if (finalizedEvidence.length) await Promise.all(finalizedEvidence.map((evidence) => deleteContractEvidenceFile(session.officeId!, session.username, id, evidence).catch(() => undefined)));
      return { error: error instanceof Error ? error.message : "No se pudo guardar el contrato." };
    }
    const cleanupResults = await Promise.allSettled(removedEvidence.map((evidence) => deleteContractEvidenceFile(session.officeId!, session.username, id, evidence)));
    const cleanupFailed = cleanupResults.some((result) => result.status === "rejected");
    if (cleanupFailed) console.error(`No se pudieron eliminar todas las imágenes retiradas del contrato ${id} en el almacenamiento.`);
    if (session.role === "asesor" && current.estado === "observado") {
      await changeContractState(id, "revision", session.username, "El asesor guardó los cambios y reenvió el contrato para revisión legal.");
    }
    revalidatePath("/contratos");
    revalidatePath(`/contratos/${id}`);
    return { ok: current.estado === "observado" && session.role === "asesor"
      ? cleanupFailed ? "Cambios guardados y contrato reenviado. Administración deberá revisar la limpieza de imágenes retiradas." : "Cambios guardados y contrato reenviado a revisión legal."
      : "Cambios guardados" };
  }
  const configuredCurrency = await getContractCurrency(parsed.data.tipo);
  const advisorsCanChangeCurrency = await getAdvisorCurrencyChangeAllowed();
  if (!canChooseContractCurrency(session.role, advisorsCanChangeCurrency) && configuredCurrency !== parsed.data.moneda) return { error: "La divisa del formulario cambió. Recarga la página antes de crear el contrato." };
  const selectedCurrency = parsed.data.moneda;
  const commission = await getContractCommissionForType(parsed.data.tipo, input.comision);
  const currencyDefinition = await getCurrencyDefinition(selectedCurrency);
  if (!currencyDefinition?.enabled || currencyDefinition.bobPerUnit === null) return { error: "La divisa seleccionada ya no está activa o no tiene tipo de cambio." };
  const evidenceSessionId = String(fd.get("evidenceSessionId") ?? "");
  let evidenceIds: string[];
  try {
    const submittedIds = JSON.parse(String(fd.get("evidenceIds") ?? "[]")) as unknown;
    if (!Array.isArray(submittedIds) || submittedIds.some((id) => typeof id !== "string")) throw new Error();
    evidenceIds = submittedIds;
  } catch {
    return { error: "No se pudo verificar la lista de imágenes adjuntas. Vuelve a cargarlas." };
  }
  if (!isEvidenceIdentifier(evidenceSessionId)) return { error: "La sesión de carga de imágenes venció. Vuelve a cargar las imágenes." };
  if (evidenceIds.length < MIN_CONTRACT_EVIDENCE_FILES || evidenceIds.length > MAX_CONTRACT_EVIDENCE_IMAGES) {
    return { error: `Adjunta al menos ${MIN_CONTRACT_EVIDENCE_FILES} documentos entre imágenes y PDF, y no más de ${MAX_CONTRACT_EVIDENCE_IMAGES} en total.` };
  }

  const newContractId = crypto.randomUUID().slice(0, 8);
  let evidencias;
  try {
    evidencias = await finalizeStagedContractEvidence(session.officeId!, session.username, evidenceSessionId, newContractId, evidenceIds);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudieron asociar las imágenes al contrato." };
  }
  let created;
  try {
    created = await createContract(
      { ...input, estado: "revision", comision: commission, moneda: selectedCurrency, monedaNombre: currencyDefinition.name, monedaSingular: currencyDefinition.singularName, monedaSimbolo: currencyDefinition.symbol },
      session,
      creator?.advisorProfile,
      templateVersionId,
      { id: newContractId, evidencias },
    );
  } catch {
    await removeContractEvidenceFiles(session.officeId!, session.username, newContractId);
    return { error: "No se pudo guardar el contrato. Las imágenes no se asociaron." };
  }
  redirect(`/contratos/${created.id}?enviado=1`);
  });
}
export async function saveEnabledContractTypesAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
    const selected = fd.getAll("enabledContractTypes").map(String);
    try {
      const enabled = await setEnabledContractTypeIds(selected);
      revalidatePath("/gestion-contratos");
      revalidatePath("/contratos/nuevo");
      return { ok: `Se guardaron ${enabled.length} tipos de contrato disponibles para la oficina.` };
    } catch (error) {
      return { error: (error as Error).message };
    }
  });
}

export async function saveAdvisorCurrencyChangeAllowedAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const allowed = fd.get("allowed") === "true";
  try {
    await setAdvisorCurrencyChangeAllowed(allowed);
    revalidatePath("/configuracion-contratos");
    revalidatePath("/contratos/nuevo");
    return { ok: allowed ? "Los asesores podrán elegir una divisa activa al crear contratos." : "Los asesores usarán la divisa asignada a cada tipo de contrato." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo guardar el permiso." };
  }
  });
}

export async function saveContractCommissionSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
    const ids = ["exclusiva-venta", "exclusiva-alquiler", "exclusiva-anticretico", "exclusiva-rural"] as const;
    const raw = Object.fromEntries(ids.map((id) => [id, String(fd.get(id) ?? "").trim()]));
    if (Object.values(raw).some((value) => value === "")) return { error: "Completa la comisión para cada tipo de contrato." };
    const schema = z.object({
      "exclusiva-venta": z.coerce.number().finite().min(0).max(100),
      "exclusiva-alquiler": z.coerce.number().finite().min(0).max(100),
      "exclusiva-anticretico": z.coerce.number().finite().min(0).max(100),
      "exclusiva-rural": z.coerce.number().finite().min(0).max(100),
    });
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return { error: "Cada comisión debe ser un porcentaje entre 0 y 100." };
    try {
      await setContractCommissionSettings(parsed.data);
      revalidatePath("/configuracion-contratos");
      revalidatePath("/contratos/nuevo");
      revalidatePath("/contratos");
      return { ok: "Las comisiones se guardaron para los nuevos contratos." };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudieron guardar las comisiones." };
    }
  });
}
export async function saveContractCurrencyAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const parsed = z.object({
    tipo: z.enum(TEMPLATE_CONTRACT_TYPES.map((item) => item.id) as [string, ...string[]]),
    moneda: z.string().regex(/^[A-Z]{3}$/),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await setContractCurrency(parsed.data.tipo, parsed.data.moneda);
  } catch (error) {
    return { error: (error as Error).message };
  }
  revalidatePath("/configuracion-contratos");
  revalidatePath("/contratos/nuevo");
  return { ok: `Divisa ${parsed.data.moneda} guardada para ${CONTRACT_TYPES.find((item) => item.id === parsed.data.tipo)?.label}.` };
  });
}
export async function saveCurrencyDefinitionAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const raw = Object.fromEntries(fd);
  const parsed = z.object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Usa un código de tres letras, por ejemplo PYG."),
    name: z.string().trim().min(2).max(60),
    singularName: z.string().trim().min(2).max(60),
    symbol: z.string().trim().min(1).max(8),
    bobPerUnit: z.union([z.literal(""), z.coerce.number().finite().positive().max(1_000_000)]),
    enabled: z.enum(["true", "false"]),
  }).safeParse({
    ...raw,
    bobPerUnit: String(raw.bobPerUnit ?? ""),
    enabled: raw.enabled === "on" || raw.enabled === "true" ? "true" : "false",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la divisa." };

  const catalog = await getCurrencyCatalog();
  const current = catalog.find((item) => item.code === parsed.data.code);
  if (raw.isNew === "true" && current) return { error: `La divisa ${parsed.data.code} ya existe. Usa “Editar” en el catálogo.` };
  if (!current && raw.isNew !== "true") return { error: "No se encontró la divisa que intentas actualizar." };
  const rate = parsed.data.bobPerUnit === "" ? null : parsed.data.bobPerUnit;
  const enabled = parsed.data.enabled === "true";
  if (!enabled && current) {
    const assigned = await Promise.all(TEMPLATE_CONTRACT_TYPES.map(async (type) => [type.label, await getContractCurrency(type.id)] as const));
    const assignedTo = assigned.filter(([, currency]) => currency === current.code).map(([label]) => label);
    if (assignedTo.length) return { error: `Antes de desactivar ${current.code}, cambia la divisa de: ${assignedTo.join(", ")}.` };
  }

  try {
    await setCurrencyDefinition({ code: parsed.data.code, name: parsed.data.name, singularName: parsed.data.singularName, symbol: parsed.data.symbol, bobPerUnit: rate, enabled });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo guardar la divisa." };
  }
  revalidatePath("/configuracion-contratos");
  revalidatePath("/contratos/nuevo");
  revalidatePath("/dashboard");
  return { ok: `${parsed.data.code} guardada correctamente.` };
  });
}
export async function deleteCurrencyDefinitionAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
    const parsed = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Código de divisa inválido.") })
      .safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Selecciona una divisa válida." };

    const contracts = await listContracts();
    const contractUsageCount = contracts.filter((contract) => contract.moneda === parsed.data.code).length;
    if (contractUsageCount > 0) {
      return { error: `No se puede eliminar ${parsed.data.code}: está registrada en ${contractUsageCount} contrato(s). Desactívala si no quieres usarla en nuevos contratos.` };
    }

    try {
      await deleteCurrencyDefinition(parsed.data.code);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudo eliminar la divisa." };
    }

    revalidatePath("/configuracion-contratos");
    revalidatePath("/contratos/nuevo");
    revalidatePath("/dashboard");
    return { ok: `La divisa ${parsed.data.code} fue eliminada del catálogo de esta oficina.` };
  });
}

export async function saveDashboardExchangeRateAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const parsed = z.object({
    exchangeRate: z.coerce.number().finite().positive("El tipo de cambio debe ser mayor que cero.").max(1_000_000, "El tipo de cambio supera el límite permitido."),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    await setDashboardExchangeRate(parsed.data.exchangeRate);
    revalidatePath("/configuracion-contratos");
    revalidatePath("/dashboard");
    return { ok: "Tipo de cambio guardado. El dashboard ya usa el nuevo valor." };
  } catch (error) {
    return { error: `No se pudo guardar el tipo de cambio: ${(error as Error).message}` };
  }
  });
}

function parseFormOptionList(value: string, label: string) {
  const options = [...new Set(value.split(/[\r\n,]+/).map((item) => item.trim()).filter(Boolean))];
  if (!options.length) throw new Error(`Agrega al menos una opción para ${label.toLowerCase()}.`);
  if (options.length > 100) throw new Error(`La lista de ${label.toLowerCase()} no puede superar 100 opciones.`);
  if (options.some((item) => item.length > 60 || !/^[\p{L}\p{M}0-9][\p{L}\p{M}0-9\s.'’()/-]*$/u.test(item))) {
    throw new Error(`Revisa ${label.toLowerCase()}: usa texto de hasta 60 caracteres por opción.`);
  }
  return options;
}

function parseCountryCallingCodes(value: string): CountryCallingCode[] {
  const lines = value.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error("Agrega al menos un código de país.");
  if (lines.length > 250) throw new Error("La lista de códigos de país no puede superar 250 opciones.");
  const options = lines.map((line) => {
    const [rawCode, rawDial, ...rawName] = line.split("|").map((item) => item.trim());
    const code = rawCode?.toUpperCase() ?? "";
    const dial = rawDial ?? "";
    const name = rawName.join(" | ").trim();
    if (!/^[A-Z]{2}$/.test(code) || !/^\+[1-9][0-9]{0,3}$/.test(dial) || !/^[\p{L}\p{M}][\p{L}\p{M}\s.'’()-]{1,59}$/u.test(name)) {
      throw new Error(`Formato inválido en “${line}”. Usa el código ISO de dos letras|PREFIJO|PAÍS, por ejemplo BO|+591|Bolivia.`);
    }
    return { code, dial, name };
  });
  const codes = options.map((item) => item.code);
  if (new Set(codes).size !== codes.length) throw new Error("No repitas el código ISO de dos letras del país.");
  return options;
}
export async function saveContractPrintSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const watermarkMode = String(fd.get("watermarkMode") ?? "");
  if (!["text", "image", "none"].includes(watermarkMode)) return { error: "Selecciona una opción válida de marca de agua." };

  let watermarkImage: string | undefined;
  if (watermarkMode === "image") {
    const candidate = String(fd.get("watermarkImage") ?? "");
    const match = candidate.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) return { error: "Carga una imagen PNG, JPG o WebP para usarla como marca de agua." };
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.length > 300 * 1024) return { error: "La marca de agua no puede superar 300 KB." };
    const validSignature = match[1] === "png"
      ? bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      : match[1] === "jpeg"
        ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
        : bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
    if (!validSignature) return { error: "El archivo no coincide con su formato de imagen." };
    watermarkImage = candidate;
  }

  try {
    await setContractPrintSettings({ watermarkMode: watermarkMode as "text" | "image" | "none", watermarkImage });
    revalidatePath("/configuracion-contratos");
    return { ok: watermarkMode === "none" ? "Se guardó la impresión sin marca de agua." : "Se guardó la configuración de marca de agua." };
  } catch (error) {
    return { error: `No se pudo guardar la configuración de impresión: ${(error as Error).message}` };
  }
  });
}
export async function saveContractFormOptionsAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  try {
    const propertyTypes = parseFormOptionList(String(fd.get("propertyTypes") ?? ""), "Tipos de inmueble");
    const identityCities = parseFormOptionList(String(fd.get("identityCities") ?? ""), "Ciudades de expedición");
    const countryCallingCodes = parseCountryCallingCodes(String(fd.get("countryCallingCodes") ?? ""));
    const validityUnits = [...new Set(fd.getAll("validityUnits").map(String))];
    if (!validityUnits.length) throw new Error("Deja al menos una unidad de vigencia habilitada.");
    if (validityUnits.some((unit) => !isContractValidityUnit(unit))) throw new Error("Selecciona unidades de vigencia válidas.");
    await setContractFormOptions({ propertyTypes, identityCities, countryCallingCodes, validityUnits: validityUnits as ContractFormOptions["validityUnits"] });
    revalidatePath("/configuracion-contratos");
    revalidatePath("/contratos/nuevo");
    revalidatePath("/contratos/[id]", "page");
    return { ok: "Se guardaron las opciones del formulario de contratos." };
  } catch (error) {
    return { error: (error as Error).message };
  }
  });
}

/* ---------- Usuarios (solo admin) ---------- */
export async function createUserAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  const parsed = z
    .object({
      username: z.string().trim().regex(/^[a-z0-9._-]{3,30}$/i, "Usuario: 3-30 caracteres, sin espacios"),
      name: z.string().trim().min(2, "Indica el nombre"),
      role: z.enum(["admin", "administrativo", "legal", "asesor"]),
      password: z.string().min(8, "La contraseña necesita al menos 8 caracteres"),
      officeId: z.string().optional(),
    })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (session.role === "administrativo" && parsed.data.role === "admin") return { error: "El rol Administrativo no puede crear cuentas de administración." };
  if (isPlatformAdminUsername(parsed.data.username)) return { error: "Ese usuario está reservado para la administración de plataforma." };
  const officeId = session.platformAdmin ? parsed.data.officeId : session.officeId;
  if (!officeId || (session.platformAdmin && !parsed.data.officeId)) return { error: "Selecciona una oficina para el usuario." };
  const office = await getOffice(officeId);
  if (!office || !isOfficeAccessActive(office)) return { error: "La oficina está inactiva o su suscripción venció." };
  try {
    await createUser({ ...parsed.data, officeId, role: parsed.data.role as Role });
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/usuarios");
  return { ok: `Usuario ${parsed.data.username} creado` };
}

export async function updateUserAction(username: string, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
    const user = await getUser(username);
    if (!user) return { error: "No se encontró el usuario que intentas editar." };
    if (user.platformAdmin || isPlatformAdminUsername(user.username)) {
      return { error: "La cuenta de administrador de plataforma está protegida." };
    }
    if (session.role === "administrativo" && user.role === "admin") return { error: "El rol Administrativo no puede modificar cuentas de administración." };
    if (!session.platformAdmin && user.officeId !== session.officeId) {
      return { error: "No tienes permiso para editar usuarios de otra oficina." };
    }

    const parsed = z.object({
      name: z.string().trim().min(2, "Indica el nombre completo.").max(100, "El nombre no puede superar 100 caracteres."),
      role: z.enum(["admin", "administrativo", "legal", "asesor"]),
      officeId: z.string().optional(),
    }).safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    if (session.role === "administrativo" && parsed.data.role === "admin") return { error: "El rol Administrativo no puede asignar el rol Administrador." };
    if (username === session.username && parsed.data.role !== user.role) {
      return { error: "No puedes cambiar tu propio rol." };
    }

    const officeId = session.platformAdmin ? parsed.data.officeId : session.officeId;
    if (!officeId) return { error: "Selecciona una oficina para el usuario." };
    if (session.platformAdmin && !parsed.data.officeId) return { error: "Selecciona la oficina correspondiente." };
    const office = await getOffice(officeId);
    if (!office) return { error: "La oficina seleccionada ya no existe." };
    if (officeId !== user.officeId && !isOfficeAccessActive(office)) {
      return { error: "No se puede asignar el usuario a una oficina inactiva o con la suscripción vencida." };
    }

    try {
      await patchUser(username, {
        name: parsed.data.name,
        role: parsed.data.role as Role,
        officeId,
        ...(officeId !== user.officeId && typeof user.activeBeforeOfficeSuspension === "boolean"
          ? { active: user.activeBeforeOfficeSuspension, activeBeforeOfficeSuspension: undefined }
          : {}),
      }, { allowCrossOffice: session.platformAdmin });
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudo actualizar el usuario." };
    }

    revalidatePath("/usuarios");
    revalidatePath("/", "layout");
    return { ok: `Datos de ${parsed.data.name} actualizados${session.platformAdmin ? ` para ${office.name}` : ""}.` };
  });
}

export async function createOfficeAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requirePlatformAdmin();
  const parsed = z.object({ name: z.string().trim().min(3).max(100), subscriptionEndsOn: z.string().optional() })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la oficina." };
  try {
    const office = await createOffice(parsed.data, session.username);
    revalidatePath("/empresas");
    revalidatePath("/usuarios");
    return { ok: `Se creó ${office.name} y su carpeta privada en Bunny Storage.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo crear la oficina." };
  }
}

export async function renameOfficeAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requirePlatformAdmin();
  const parsed = z.object({ name: z.string().trim().min(3, "El nombre debe tener al menos 3 caracteres.").max(100, "El nombre no puede superar 100 caracteres.") })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el nombre de la oficina." };
  try {
    const office = await renameOffice(id, parsed.data.name, session.username);
    revalidatePath("/empresas");
    revalidatePath("/usuarios");
    revalidatePath("/dashboard");
    revalidatePath("/contratos");
    revalidatePath("/cierres");
    revalidatePath("/", "layout");
    return { ok: `El nombre de la oficina se actualizó a ${office.name}.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo cambiar el nombre de la oficina." };
  }
}

export async function updateOfficeSubscriptionAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requirePlatformAdmin();
  const parsed = z.object({ status: z.enum(["active", "inactive"]), subscriptionEndsOn: z.string().optional() })
    .safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "Revisa el estado y la fecha de suscripción." };
  try {
    const office = await updateOfficeSubscription(id, parsed.data, session.username);
    revalidatePath("/empresas");
    revalidatePath("/usuarios");
    return { ok: office.status === "inactive" && parsed.data.status === "active" ? "La fecha de vigencia venció; la oficina y sus usuarios permanecen inactivos." : "Suscripción y acceso actualizados." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo actualizar la oficina." };
  }
}

export async function setOfficeClosuresEnabledAction(id: string, enabled: boolean) {
  const session = await requirePlatformAdmin();
  try {
    const office = await setOfficeClosuresEnabled(id, enabled, session.username);
    revalidatePath("/empresas");
    revalidatePath("/cierres");
    revalidatePath("/", "layout");
    return { ok: office.closuresEnabled ? "Gestión de cierres habilitada para la oficina." : "Gestión de cierres deshabilitada para la oficina." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudo actualizar el módulo." };
  }
}

export async function submitClosureDeclaration(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["asesor"]);
  if (!session.officeId) return { error: "La sesión no tiene una oficina activa." };
  const officeId = session.officeId;
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  return withSessionTenant(session, async () => {
    const closureSettings = await getClosureSettings();
    if (!isClosureSetupComplete(closureSettings)) return { error: "La administración aún no completó la configuración de categorías y comisiones de cierres." };
    const account = closureSettings.commissionAccount;
    if (!account || !account.bank.trim() || !account.account.trim() || !account.holder.trim() || !account.taxId.trim()) return { error: "La cuenta bancaria para depósitos aún no está configurada por Administración." };
    const officeUsers = await listUsers();
    const advisorsInOffice = officeUsers.filter((user) => user.role === "asesor" && user.active);
    const registeringAdvisor = advisorsInOffice.find((user) => user.username === session.username);
    if (!registeringAdvisor?.closureCategoryId) return { error: "Tu cuenta aún no tiene una categoría de cierre activa asignada." };
    const parsed = z.object({
      propertyId: z.string().trim().min(2, "Indica el ID del inmueble.").max(100),
      registrationRole: z.enum(["CAPTADOR", "COLOCADOR", "AMBOS"]),
      closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indica una fecha válida."),
      captadorUsername: z.string().trim().min(2).max(100),
      colocadorUsername: z.string().trim().min(2).max(100),
      captadorExternal: z.enum(["si", "no"]).transform((value) => value === "si"),
      colocadorExternal: z.enum(["si", "no"]).transform((value) => value === "si"),
      captadorExternalName: z.string().trim().max(120).optional().default(""),
      captadorExternalOffice: z.string().trim().max(120).optional().default(""),
      captadorExternalPhone: z.string().trim().max(40).optional().default(""),
      colocadorExternalName: z.string().trim().max(120).optional().default(""),
      colocadorExternalOffice: z.string().trim().max(120).optional().default(""),
      colocadorExternalPhone: z.string().trim().max(40).optional().default(""),
      propertyAddress: z.string().trim().min(3, "Indica la dirección del inmueble.").max(240),
      propertyType: z.string().trim().max(100).optional(),
      propertyTitle: z.string().trim().max(160).optional(),
      propertyUrl: z.string().trim().url("La URL del inmueble no es válida.").max(500).optional().or(z.literal("")),
      transactionType: z.enum(["VENTA", "ALQUILER", "ANTICRÉTICO"]),
      transactionCurrency: z.enum(["BOB", "USD"]),
      transactionAmount: z.coerce.number().finite().positive("El monto debe ser mayor a cero."),
      exchangeRate: z.preprocess((value) => value === "" || value === undefined ? "1" : value, z.coerce.number().finite().positive("El tipo de cambio debe ser mayor a cero.").max(1_000_000, "El tipo de cambio supera el límite permitido.")),
      ownerName: z.string().trim().max(120).optional().default(""),
      ownerPhone: z.string().trim().max(40).optional().default(""),
      clientName: z.string().trim().max(120).optional().default(""),
      clientPhone: z.string().trim().max(40).optional().default(""),
      exclusive: z.enum(["si", "no"]).transform((value) => value === "si"),
    }).safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del cierre." };
    if (parsed.data.transactionCurrency === "USD" && !String(fd.get("exchangeRate") ?? "").trim()) return { error: "Indica el tipo de cambio aplicado a la operación en dólares." };
    if ((parsed.data.registrationRole === "CAPTADOR" || parsed.data.registrationRole === "AMBOS") && (!parsed.data.ownerName || !parsed.data.ownerPhone)) return { error: "Completa el nombre y teléfono del propietario para el rol de captador." };
    if ((parsed.data.registrationRole === "COLOCADOR" || parsed.data.registrationRole === "AMBOS") && (!parsed.data.clientName || !parsed.data.clientPhone)) return { error: "Completa el nombre y teléfono del cliente para el rol de colocador." };
    if (!isRealISODate(parsed.data.closingDate)) return { error: "La fecha del cierre no es válida." };
    if (parsed.data.propertyUrl && !/^https:\/\//i.test(parsed.data.propertyUrl)) return { error: "La URL de la propiedad debe comenzar con https://." };
    if (parsed.data.registrationRole === "CAPTADOR" && (parsed.data.captadorUsername !== session.username || parsed.data.captadorExternal)) return { error: "Si declaras como captador, debes figurar en ese rol con tu propio usuario." };
    if (parsed.data.registrationRole === "COLOCADOR" && (parsed.data.colocadorUsername !== session.username || parsed.data.colocadorExternal)) return { error: "Si declaras como colocador, debes figurar en ese rol con tu propio usuario." };
    if (parsed.data.registrationRole === "AMBOS" && (parsed.data.captadorUsername !== session.username || parsed.data.colocadorUsername !== session.username || parsed.data.captadorExternal || parsed.data.colocadorExternal)) return { error: "Si declaras ambos roles, debes figurar como captador y colocador." };
    if (parsed.data.captadorExternal && (!parsed.data.captadorExternalName || !parsed.data.captadorExternalOffice || !parsed.data.captadorExternalPhone)) return { error: "Completa el nombre, oficina y teléfono del captador externo." };
    if (parsed.data.colocadorExternal && (!parsed.data.colocadorExternalName || !parsed.data.colocadorExternalOffice || !parsed.data.colocadorExternalPhone)) return { error: "Completa el nombre, oficina y teléfono del colocador externo." };
    const closureId = crypto.randomUUID();
    const uploadedReceipts: { slot: "payment" | "office" | "team-leader"; evidence: Awaited<ReturnType<typeof saveClosureReceipt>> }[] = [];
    try {
      const captador = parsed.data.captadorExternal ? undefined : advisorsInOffice.find((user) => user.username === parsed.data.captadorUsername);
      const colocador = parsed.data.colocadorExternal ? undefined : advisorsInOffice.find((user) => user.username === parsed.data.colocadorUsername);
      if ((!captador && !parsed.data.captadorExternal) || (!colocador && !parsed.data.colocadorExternal)) return { error: "Selecciona asesores activos de esta oficina o completa los datos del asesor externo." };
      const property = await buscarPropiedadPorId(parsed.data.propertyId);
      if (!property) return { error: "No se pudo volver a verificar la publicación de C21. Busca nuevamente el ID e inténtalo otra vez." };
      const verifiedTransactionType = property.tipoOperacion ?? parsed.data.transactionType;
      const category = closureSettings.categories.find((item) => item.id === registeringAdvisor.closureCategoryId && item.active);
      if (!category) return { error: "Tu categoría de cierre está inactiva. Contacta a Administración." };
      const assignedTeam = registeringAdvisor.closureTeamId
        ? closureSettings.groups.find((group) => group.id === registeringAdvisor.closureTeamId && group.type === "TEAM" && group.active)
        : undefined;
      if (registeringAdvisor.closureTeamId && !assignedTeam) return { error: "Tu Team está inactivo o no existe. Contacta a Administración." };
      const teamLeader = assignedTeam?.leaderUsername ? advisorsInOffice.find((user) => user.username === assignedTeam.leaderUsername) : undefined;
      if (assignedTeam && !teamLeader) return { error: "El Team asignado no tiene un Team Leader activo en esta oficina." };
      // PropBot aplica el reparto Team solo a sus integrantes; el Team Leader
      // conserva el reparto individual de su categoría.
      const usesTeamCommission = Boolean(assignedTeam && assignedTeam.leaderUsername !== session.username);
      if (usesTeamCommission && category.teamOfficePercent + category.teamLeaderPercent <= 0) return { error: "Los porcentajes de comisión Team de tu categoría aún no están configurados. Contacta a Administración." };
      const commission = calculateClosureCommission({
        amount: parsed.data.transactionAmount * (parsed.data.transactionCurrency === "USD" ? parsed.data.exchangeRate : 1),
        transactionType: verifiedTransactionType,
        sameAdvisor: !parsed.data.captadorExternal && !parsed.data.colocadorExternal && parsed.data.captadorUsername === parsed.data.colocadorUsername,
        nationalPercent: closureSettings.nationalOfficePercent!,
        category,
        isTeam: usesTeamCommission,
      });
      const requiredReceiptSlots = usesTeamCommission ? ["office", "team-leader"] as const : ["payment"] as const;
      const isValidReceipt = (bytes: Buffer, mimeType: string) => {
        if (mimeType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        if (mimeType === "image/png") return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        if (mimeType === "image/webp") return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
        return false;
      };
      const receiptData: Record<string, Awaited<ReturnType<typeof saveClosureReceipt>>> = {};
      const receiptFiles = new Map<(typeof requiredReceiptSlots)[number], { file: File; bytes: Buffer }>();
      for (const slot of requiredReceiptSlots) {
        const file = fd.get(slot === "payment" ? "paymentReceipt" : slot === "office" ? "officeReceipt" : "teamLeaderReceipt");
        if (!(file instanceof File) || file.size === 0) return { error: usesTeamCommission ? "Adjunta los comprobantes de pago a la oficina y al Team Leader." : "Adjunta la imagen del comprobante de pago de la comisión." };
        if (file.size > MAX_CONTRACT_EVIDENCE_BYTES) return { error: "Cada comprobante debe pesar como máximo 1 MB." };
        const bytes = Buffer.from(await file.arrayBuffer());
        if (!isValidReceipt(bytes, file.type)) return { error: "Adjunta imágenes válidas en JPG, PNG o WebP." };
        receiptFiles.set(slot, { file, bytes });
      }
      for (const slot of requiredReceiptSlots) {
        const { file, bytes } = receiptFiles.get(slot)!;
        const evidence = await saveClosureReceipt(officeId, session.username, closureId, slot, file.name, file.type, bytes);
        uploadedReceipts.push({ slot, evidence });
        receiptData[slot] = evidence;
      }
      const {
        captadorExternalName, captadorExternalOffice, captadorExternalPhone,
        colocadorExternalName, colocadorExternalOffice, colocadorExternalPhone,
        transactionCurrency, exchangeRate,
        ...declarationData
      } = parsed.data;
      await createClosure({
        ...declarationData,
        transactionCurrency,
        exchangeRate: transactionCurrency === "USD" ? exchangeRate : 1,
        propertyId: property.id,
        propertyAddress: property.direccion ?? "Dirección no publicada en C21",
        propertyType: property.tipoInmueble ?? "No especificado",
        propertyTitle: property.titulo,
        propertyUrl: property.url,
        transactionType: verifiedTransactionType,
        ...(receiptData.payment ? { paymentReceipt: receiptData.payment } : {}),
        ...(receiptData.office ? { officeReceipt: receiptData.office } : {}),
        ...(receiptData["team-leader"] ? { teamLeaderReceipt: receiptData["team-leader"] } : {}),
        commissionAccountSnapshot: { bank: account.bank, account: account.account, holder: account.holder, taxId: account.taxId },
        captadorName: parsed.data.captadorExternal ? captadorExternalName : captador!.advisorProfile?.fullName ?? captador!.name,
        captadorOffice: parsed.data.captadorExternal ? captadorExternalOffice : office.name,
        captadorPhone: parsed.data.captadorExternal ? captadorExternalPhone : captador!.advisorProfile?.mobile,
        captadorExternal: parsed.data.captadorExternal,
        colocadorName: parsed.data.colocadorExternal ? colocadorExternalName : colocador!.advisorProfile?.fullName ?? colocador!.name,
        colocadorOffice: parsed.data.colocadorExternal ? colocadorExternalOffice : office.name,
        colocadorPhone: parsed.data.colocadorExternal ? colocadorExternalPhone : colocador!.advisorProfile?.mobile,
        colocadorExternal: parsed.data.colocadorExternal,
      }, officeId, session.username, session.name, {
        ...commission,
        categoryIdSnapshot: category.id,
        categoryNameSnapshot: category.name,
        ...(assignedTeam ? { teamIdSnapshot: assignedTeam.id, teamNameSnapshot: assignedTeam.name } : {}),
        ...(teamLeader ? { teamLeaderUsernameSnapshot: teamLeader.username, teamLeaderNameSnapshot: teamLeader.advisorProfile?.fullName ?? teamLeader.name } : {}),
      }, closureId);
      revalidatePath("/cierres");
      revalidatePath("/cierres/nueva");
      revalidatePath("/dashboard");
      return { ok: "Declaratoria registrada y enviada a revisión de tu oficina.", revision: Date.now().toString() };
    } catch (error) {
      // A Bunny upload may succeed before a later upload or Redis write fails.
      // Remove any orphaned images so incomplete submissions do not accumulate.
      await Promise.all(uploadedReceipts.map(({ slot, evidence }) => deleteClosureReceipt(officeId, session.username, closureId, slot, evidence).catch(() => undefined)));
      return { error: error instanceof Error ? error.message : "No se pudo registrar el cierre." };
    }
  });
}

export async function saveClosureOfficeSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  if (session.platformAdmin || !session.officeId) return { error: "La configuración de cierres se administra dentro de cada oficina." };
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("settings") ?? "")); } catch { return { error: "No se pudo leer la configuración enviada." }; }
  const categorySchema = z.object({ id: z.string().min(1).max(80), name: z.string().trim().min(2).max(80), advisorPercent: z.coerce.number().min(0).max(100), teamOfficePercent: z.coerce.number().min(0).max(100), teamLeaderPercent: z.coerce.number().min(0).max(100), active: z.boolean() });
  const groupSchema = z.object({ id: z.string().min(1).max(80), name: z.string().trim().min(2).max(80), type: z.enum(["TEAM", "TRIPLE_21"]), active: z.boolean(), leaderUsername: z.string().optional() });
  const parsed = z.object({ nationalOfficePercent: z.coerce.number().min(0).max(100), categories: z.array(categorySchema).max(50), groups: z.array(groupSchema).max(20), commissionAccount: z.object({ bank: z.string().trim().max(120), account: z.string().trim().max(120), holder: z.string().trim().max(120), taxId: z.string().trim().max(80) }).optional() }).safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los valores de la configuración." };
  if (parsed.data.categories.length === 0) return { error: "Registra al menos una categoría de asesor." };
  if (parsed.data.categories.some((item) => item.teamOfficePercent + item.teamLeaderPercent > 100)) return { error: "La suma de oficina y Team Leader no puede superar 100 % en una categoría." };
  const accountValues = parsed.data.commissionAccount ? Object.values(parsed.data.commissionAccount).map((value) => value.trim()) : [];
  if (accountValues.some(Boolean) && accountValues.some((value) => !value)) return { error: "Completa todos los datos bancarios o deja la cuenta sin configurar." };
  if (accountValues.length && !accountValues.some(Boolean)) parsed.data.commissionAccount = undefined;
  const duplicateCategoryNames = parsed.data.categories.map((item) => item.name.trim().toLocaleLowerCase("es"));
  const duplicateGroupNames = parsed.data.groups.map((item) => `${item.type}:${item.name.trim().toLocaleLowerCase("es")}`);
  if (new Set(duplicateCategoryNames).size !== duplicateCategoryNames.length || new Set(duplicateGroupNames).size !== duplicateGroupNames.length) return { error: "No se permiten nombres repetidos en categorías o equipos del mismo tipo." };
  if (new Set(parsed.data.categories.map((item) => item.id)).size !== parsed.data.categories.length || new Set(parsed.data.groups.map((item) => item.id)).size !== parsed.data.groups.length) return { error: "No se permiten identificadores repetidos." };
  if (parsed.data.groups.filter((item) => item.type === "TEAM").length > 4 || parsed.data.groups.filter((item) => item.type === "TRIPLE_21").length > 5) return { error: "Se permiten hasta 4 Teams y 5 Equipos Triple 21." };
  const officeUsers = await withSessionTenant(session, () => listUsers());
  const eligibleLeaders = new Set(officeUsers.filter((user) => user.role === "asesor" && user.active).map((user) => user.username));
  for (const group of parsed.data.groups) {
    const requiresLeader = group.active && group.type === "TEAM";
    if ((requiresLeader || group.leaderUsername) && !eligibleLeaders.has(group.leaderUsername ?? "")) {
      const label = group.type === "TEAM" ? "Team Leader" : "capitán";
      return { error: `Asigna un asesor activo de esta oficina como ${label} de ${group.name}.` };
    }
  }
  const saved = await withSessionTenant(session, () => saveClosureSettings(parsed.data as ClosureOfficeSettings, session.username));
  revalidatePath("/cierres/configuracion");
  revalidatePath("/cierres/asesores");
  revalidatePath("/cierres/nueva");
  return { ok: `Configuración guardada: ${saved.categories.length} categorías y ${saved.groups.length} equipos.` };
}

export async function assignClosureAdvisorAction(username: string, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  if (session.platformAdmin || !session.officeId) return { error: "Las asignaciones se administran dentro de cada oficina." };
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  return withSessionTenant(session, async () => {
    const target = await getUser(username);
    if (!target || target.role !== "asesor" || target.officeId !== session.officeId) return { error: "El usuario no es un asesor de esta oficina." };
    const settings = await getClosureSettings();
    const parsed = z.object({ categoryId: z.string(), teamId: z.string(), triple21GroupId: z.string() }).safeParse(Object.fromEntries(fd));
    if (!parsed.success) return { error: "Revisa las asignaciones seleccionadas." };
    const { categoryId, teamId, triple21GroupId } = parsed.data;
    if (categoryId && !settings.categories.some((item) => item.id === categoryId && item.active)) return { error: "Selecciona una categoría activa." };
    if (teamId && !settings.groups.some((item) => item.id === teamId && item.type === "TEAM" && item.active)) return { error: "Selecciona un Team activo." };
    if (triple21GroupId && !settings.groups.some((item) => item.id === triple21GroupId && item.type === "TRIPLE_21" && item.active)) return { error: "Selecciona un Equipo Triple 21 activo." };
    if (teamId) {
      const category = settings.categories.find((item) => item.id === categoryId && item.active);
      if (!category) return { error: "Asigna primero una categoría activa para habilitar un Team." };
      const team = settings.groups.find((item) => item.id === teamId && item.type === "TEAM" && item.active);
      if (team?.leaderUsername !== username && category.teamOfficePercent + category.teamLeaderPercent <= 0) return { error: "Configura un porcentaje de oficina o Team Leader para esta categoría antes de asignar integrantes al Team." };
    }
    await patchUser(username, { closureCategoryId: categoryId || undefined, closureTeamId: teamId || undefined, closureTriple21GroupId: triple21GroupId || undefined });
    revalidatePath("/cierres/asesores");
    revalidatePath("/cierres/nueva");
    return { ok: `Asignaciones de ${target.advisorProfile?.fullName ?? target.name} actualizadas.` };
  });
}

export async function lookupC21PropertyAction(id: string) {
  const session = await requireSession(["asesor"]);
  if (!session.officeId || session.platformAdmin) return { error: "No hay una oficina habilitada para registrar cierres." };
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  const propertyId = id.trim();
  if (!/^\d{3,12}$/.test(propertyId)) return { error: "El ID debe contener entre 3 y 12 dígitos." };
  const property = await buscarPropiedadPorId(propertyId);
  if (!property) return { error: "No se encontró la propiedad o el portal no está disponible. Revisa el ID e inténtalo de nuevo." };
  return { property };
}

export async function changeOfficeClosureStatus(id: string, status: ClosureStatus, notes: string, receiptReplacementRequired = false) {
  const session = await requireSession(["admin", "administrativo"]);
  const parsed = z.object({ status: z.enum(["observado", "verificado", "rechazado", "anulado"]), notes: z.string().max(500), receiptReplacementRequired: z.boolean() }).safeParse({ status, notes, receiptReplacementRequired });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "El estado o el motivo no son válidos." };
  if (session.platformAdmin) {
    const enabledOffices = (await listOffices()).filter((office) => office.closuresEnabled);
    for (const office of enabledOffices) {
      let updated: boolean;
      try {
        updated = await runWithTenantContext(office.id, async () => {
          if (!(await getClosure(id))) return false;
          await updateClosureStatus(id, parsed.data.status, parsed.data.notes, session.username, parsed.data.receiptReplacementRequired);
          return true;
        });
      } catch (error) {
        return { error: error instanceof Error ? error.message : "No se pudo actualizar el cierre." };
      }
      if (updated) {
        revalidatePath("/cierres");
        revalidatePath("/dashboard");
        return { ok: "Estado del cierre actualizado." };
      }
    }
    return { error: "No se encontró el cierre en una oficina con el módulo habilitado." };
  }
  if (!session.officeId) return { error: "La sesión no tiene una oficina activa." };
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  return withSessionTenant(session, async () => {
    try {
      await updateClosureStatus(id, parsed.data.status, parsed.data.notes, session.username, parsed.data.receiptReplacementRequired);
      revalidatePath("/cierres");
      revalidatePath("/dashboard");
      return { ok: "Estado del cierre actualizado." };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "No se pudo actualizar el cierre." };
    }
  });
}

export async function updateClosureContactDetailsAction(id: string, fd: FormData): Promise<FormState> {
  const session = await requireSession(["admin", "administrativo"]);
  const parsed = z.object({
    ownerName: z.string().trim().max(120).optional().default(""),
    ownerPhone: z.string().trim().max(40).optional().default(""),
    clientName: z.string().trim().max(120).optional().default(""),
    clientPhone: z.string().trim().max(40).optional().default(""),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de propietario y cliente." };
  if (Boolean(parsed.data.ownerName) !== Boolean(parsed.data.ownerPhone)) return { error: "Completa juntos el nombre y teléfono del propietario, o deja ambos vacíos." };
  if (Boolean(parsed.data.clientName) !== Boolean(parsed.data.clientPhone)) return { error: "Completa juntos el nombre y teléfono del cliente, o deja ambos vacíos." };
  const save = async () => {
    const closure = await getClosure(id);
    if (!closure) return false;
    await updateClosureContactDetails(id, parsed.data);
    return true;
  };
  try {
    if (session.platformAdmin) {
      for (const office of (await listOffices()).filter((item) => item.closuresEnabled)) {
        const saved = await runWithTenantContext(office.id, save);
        if (!saved) continue;
        revalidatePath("/cierres");
        revalidatePath(`/cierres/${id}`);
        return { ok: "Datos de propietario y cliente guardados." };
      }
      return { error: "No se encontró el cierre en una oficina con el módulo habilitado." };
    }
    if (!session.officeId) return { error: "La sesión no tiene una oficina activa." };
    const office = await getOffice(session.officeId);
    if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
    const saved = await withSessionTenant(session, save);
    if (!saved) return { error: "No se encontró el cierre en esta oficina." };
    revalidatePath("/cierres");
    revalidatePath(`/cierres/${id}`);
    return { ok: "Datos de propietario y cliente guardados." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "No se pudieron guardar los datos de contacto." };
  }
}

export async function markClosureReviewNotificationReadAction(id: string) {
  const session = await requireSession(["asesor"]);
  if (session.platformAdmin || !session.officeId) return { error: "No se encontró una oficina activa." };
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  await withSessionTenant(session, () => markClosureReviewNotificationAsRead(id, session.username));
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function submitObservedClosureCorrection(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["asesor"]);
  if (session.platformAdmin || !session.officeId) return { error: "No se encontró una oficina activa para enviar la corrección." };
  const office = await getOffice(session.officeId);
  if (!office?.closuresEnabled) return { error: "Gestión de cierres no está habilitada para esta oficina." };
  const parsed = z.object({
    closureId: z.string().uuid(),
    closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Indica una fecha válida."),
    transactionAmount: z.coerce.number().finite().positive("El monto debe ser mayor a cero."),
    exchangeRate: z.preprocess((value) => value === "" || value === undefined ? "1" : value, z.coerce.number().finite().positive("El tipo de cambio debe ser mayor a cero.").max(1_000_000)),
    ownerName: z.string().trim().max(120).optional().default(""),
    ownerPhone: z.string().trim().max(40).optional().default(""),
    clientName: z.string().trim().max(120).optional().default(""),
    clientPhone: z.string().trim().max(40).optional().default(""),
    exclusive: z.enum(["si", "no"]).transform((value) => value === "si"),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos corregidos." };
  if (!isRealISODate(parsed.data.closingDate)) return { error: "La fecha del cierre no es válida." };
  return withSessionTenant(session, async () => {
    const closure = await getClosure(parsed.data.closureId);
    if (!closure || closure.registeredBy !== session.username || closure.status !== "observado") return { error: "Este cierre ya no está disponible para corregir." };
    if ((closure.registrationRole === "CAPTADOR" || closure.registrationRole === "AMBOS") && (!parsed.data.ownerName || !parsed.data.ownerPhone)) return { error: "Completa el nombre y teléfono del propietario para el rol de captador." };
    if ((closure.registrationRole === "COLOCADOR" || closure.registrationRole === "AMBOS") && (!parsed.data.clientName || !parsed.data.clientPhone)) return { error: "Completa el nombre y teléfono del cliente para el rol de colocador." };
    const settings = await getClosureSettings();
    const advisor = (await listUsers()).find((user) => user.username === session.username);
    const configuredCategory = settings.categories.find((item) => item.id === closure.categoryIdSnapshot) ?? settings.categories.find((item) => item.id === advisor?.closureCategoryId);
    const category = {
      id: closure.categoryIdSnapshot ?? configuredCategory?.id ?? "legacy",
      name: closure.categoryNameSnapshot ?? configuredCategory?.name ?? "Categoría registrada",
      advisorPercent: closure.advisorCategoryPercent ?? configuredCategory?.advisorPercent ?? 0,
      teamOfficePercent: closure.teamOfficePercent ?? configuredCategory?.teamOfficePercent ?? 0,
      teamLeaderPercent: closure.teamLeaderPercent ?? configuredCategory?.teamLeaderPercent ?? 0,
      active: true,
    };
    const exchangeRate = closure.transactionCurrency === "BOB" ? 1 : parsed.data.exchangeRate;
    const commission = calculateClosureCommission({
      amount: parsed.data.transactionAmount * exchangeRate,
      transactionType: closure.transactionType,
      sameAdvisor: !closure.captadorExternal && !closure.colocadorExternal && closure.captadorUsername === closure.colocadorUsername,
      nationalPercent: closure.nationalOfficePercent ?? settings.nationalOfficePercent ?? 0,
      category,
      isTeam: closure.calculationType === "TEAM",
    });
    const requiredReceiptSlots = closure.calculationType === "TEAM" ? ["office", "team-leader"] as const : ["payment"] as const;
    const uploaded: { slot: (typeof requiredReceiptSlots)[number]; evidence: Awaited<ReturnType<typeof saveClosureReceipt>> }[] = [];
    try {
      const replacementReceipts: Partial<Pick<Closure, "paymentReceipt" | "officeReceipt" | "teamLeaderReceipt">> = {};
      const receiptFiles: { slot: (typeof requiredReceiptSlots)[number]; file: File; bytes: Buffer }[] = [];
      for (const slot of requiredReceiptSlots) {
        const fieldName = slot === "payment" ? "paymentReceipt" : slot === "office" ? "officeReceipt" : "teamLeaderReceipt";
        const file = fd.get(fieldName);
        if (!(file instanceof File) || file.size === 0) {
          if (closure.receiptReplacementRequired) return { error: closure.calculationType === "TEAM" ? "Administración solicitó nuevamente los comprobantes de oficina y Team Leader." : "Administración solicitó nuevamente el comprobante de comisión." };
          continue;
        }
        if (file.size > MAX_CONTRACT_EVIDENCE_BYTES) return { error: "Cada comprobante debe pesar como máximo 1 MB." };
        const bytes = Buffer.from(await file.arrayBuffer());
        if (!isValidClosureReceipt(bytes, file.type)) return { error: "Adjunta imágenes válidas en JPG, PNG o WebP." };
        receiptFiles.push({ slot, file, bytes });
      }
      for (const { slot, file, bytes } of receiptFiles) {
        const evidence = await saveClosureReceipt(session.officeId!, session.username, closure.id, slot, file.name, file.type, bytes, crypto.randomUUID());
        uploaded.push({ slot, evidence });
        if (slot === "payment") replacementReceipts.paymentReceipt = evidence;
        if (slot === "office") replacementReceipts.officeReceipt = evidence;
        if (slot === "team-leader") replacementReceipts.teamLeaderReceipt = evidence;
      }
      await saveObservedClosureCorrection(closure.id, session.username, {
        closingDate: parsed.data.closingDate,
        transactionAmount: parsed.data.transactionAmount,
        exchangeRate,
        ownerName: parsed.data.ownerName || closure.ownerName,
        ownerPhone: parsed.data.ownerPhone || closure.ownerPhone,
        clientName: parsed.data.clientName || closure.clientName,
        clientPhone: parsed.data.clientPhone || closure.clientPhone,
        exclusive: parsed.data.exclusive,
        ...replacementReceipts,
      }, commission);
      const oldReceipts: { slot: (typeof requiredReceiptSlots)[number]; evidence: ClosureEvidence }[] = [];
      for (const slot of requiredReceiptSlots) {
        if (!uploaded.some((item) => item.slot === slot)) continue;
        const evidence = slot === "payment" ? closure.paymentReceipt : slot === "office" ? closure.officeReceipt : closure.teamLeaderReceipt;
        if (evidence) oldReceipts.push({ slot, evidence });
      }
      await Promise.all(oldReceipts.map(({ slot, evidence }) => deleteClosureReceipt(closure.officeId, session.username, closure.id, slot, evidence).catch(() => undefined)));
      revalidatePath("/cierres");
      revalidatePath("/cierres/nueva");
      return { ok: "Corrección enviada. El cierre volvió a la bandeja de revisión.", revision: Date.now().toString() };
    } catch (error) {
      await Promise.all(uploaded.map(({ slot, evidence }) => deleteClosureReceipt(closure.officeId, session.username, closure.id, slot, evidence).catch(() => undefined)));
      return { error: error instanceof Error ? error.message : "No se pudo enviar la corrección." };
    }
  });
}

export async function toggleUser(username: string, active: boolean) {
  const s = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(s, async () => {
  if (s.username === username) return;
  const target = await getUser(username);
  if (!target || target.platformAdmin || isPlatformAdminUsername(target.username)) return;
  if (s.role === "administrativo" && target.role === "admin") return;
  if (active) {
    const office = target.officeId ? await getOffice(target.officeId) : null;
    if (!office || !isOfficeAccessActive(office)) return;
  }
  await patchUser(username, { active }, { allowCrossOffice: s.platformAdmin });
  revalidatePath("/usuarios");
  });
}
export async function resetPassword(username: string, fd: FormData) {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const password = String(fd.get("password") ?? "");
  const target = await getUser(username);
  if (!target || target.platformAdmin || isPlatformAdminUsername(target.username) || session.role === "administrativo" && target.role === "admin") return;
  if (password.length >= 8) await patchUser(username, { password }, { allowCrossOffice: session.platformAdmin });
  revalidatePath("/usuarios");
  });
}

/* ---------- Perfil del asesor ---------- */
export async function saveAdvisorProfile(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["asesor", "admin", "administrativo", "legal"]);
  return withSessionTenant(session, async () => {
  const parsed = z
    .object({
      fullName: z.string().trim().min(3, "Indica el nombre legal completo"),
      identityDocumentType: z.enum(ADVISOR_DOCUMENT_TYPES),
      identityNumber: z.string().trim().min(1, "Indica el número de documento"),
      identityIssuedIn: z.string().trim().default(""),
      address: z.string().trim().min(4, "Indica el domicilio"),
      mobile: z.string().trim().min(6, "Indica el teléfono móvil"),
      whatsapp: z.string().trim().min(6, "Indica el WhatsApp"),
      email: z.string().trim().email("Indica un correo válido"),
      photoId: z.string().trim().optional(),
      photoMimeType: z.string().optional(),
    })
    .superRefine((data, context) => {
      if (!validOwnerDocument(data.identityNumber, data.identityDocumentType)) {
        context.addIssue({ code: "custom", path: ["identityNumber"], message: "El número no corresponde al tipo de documento seleccionado." });
      } else if (!hasValidAdvisorIdentity(data.identityDocumentType, data.identityNumber, data.identityIssuedIn)) {
        context.addIssue({ code: "custom", path: ["identityIssuedIn"], message: "Indica el lugar de expedición de tu CI." });
      }
    })
    .safeParse({
      identityDocumentType: initialAdvisorDocumentType(undefined, String(fd.get("identityNumber") ?? "")),
      ...Object.fromEntries(fd),
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const user = await getUser(session.username);
  if (!user?.officeId) return { error: "No se encontró la cuenta del usuario." };
  const { photoId, photoMimeType, ...fields } = parsed.data;
  if (photoId && !/^[a-f0-9-]{36}$/i.test(photoId)) return { error: "La foto seleccionada no es válida. Vuelve a cargarla." };
  if (photoId && !["image/webp", "image/jpeg", "image/png"].includes(photoMimeType ?? "")) return { error: "No se pudo verificar el formato de la foto. Vuelve a cargarla." };
  const savedPhotoId = photoId || user.advisorProfile?.photoId;
  const savedPhotoMimeType = photoId ? photoMimeType : user.advisorProfile?.photoMimeType;
  if (!savedPhotoId || !savedPhotoMimeType) return { error: "Carga una foto de perfil antes de guardar tus datos." };
  if (savedPhotoId && savedPhotoMimeType) {
    try {
      await readAdvisorProfilePhoto(user.officeId, session.username, savedPhotoId, savedPhotoMimeType as NonNullable<AdvisorProfile["photoMimeType"]>);
    } catch {
      return { error: "No se encontró la foto cargada. Vuelve a seleccionarla antes de guardar." };
    }
  }
  const profile: AdvisorProfile = {
    ...fields,
    identityNumber: normalizeAdvisorIdentityNumber(fields.identityNumber, fields.identityDocumentType),
    identityIssuedIn: fields.identityDocumentType === "CI" ? fields.identityIssuedIn : "",
    photoId: savedPhotoId,
    photoMimeType: savedPhotoMimeType as NonNullable<AdvisorProfile["photoMimeType"]>,
    updatedAt: new Date().toISOString(),
  };
  await runWithTenantContext(user.officeId, () => patchUser(session.username, { advisorProfile: profile }));
  revalidatePath("/perfil");
  revalidatePath("/contratos/nuevo");
  revalidatePath("/", "layout");
  return { ok: "Perfil guardado", revision: crypto.randomUUID() };
  });
}
export async function notifySignedEvidencePending(id: string, officeId: string | undefined, _: FormState): Promise<FormState> {
  const session = await requireSession();
  if (!canReviewContracts(session) || !session.officeId || session.officeId !== officeId) {
    return { error: "Vuelve a abrir la lista desde la oficina activa para enviar el recordatorio." };
  }
  return withSessionTenant(session, async () => {
    const contract = await getContract(id);
    if (!contract || !needsSignedEvidence(contract)) return { error: "Este contrato ya no tiene un respaldo pendiente de carga." };
    const advisor = await getUser(contract.asesor);
    if (!advisor?.active || advisor.role !== "asesor" || advisor.officeId !== session.officeId) {
      return { error: "El asesor del contrato no tiene una cuenta activa en esta oficina." };
    }
    await sendSignedEvidenceReminder(contract, session.username);
    revalidatePath("/dashboard");
    return { ok: "Recordatorio enviado." };
  });
}

export async function changeContractStateAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession();
  if (!canReviewContracts(session)) return { error: "No tienes permiso para revisar contratos." };
  if (session.role === "legal" && !isAdvisorProfileComplete((await getUser(session.username))?.advisorProfile)) {
    return { error: "Completa tu perfil personal antes de registrar una revisión de Legal." };
  }
  return withSessionTenant(session, async () => {
  const currentContract = await getContract(id);
  if (currentContract?.estado === "observado") {
    return { error: "El contrato está esperando la respuesta del asesor. La revisión se habilitará cuando reenvíe las correcciones." };
  }
  const parsed = z.object({
    estado: z.enum(STATES.map((state) => state.id) as [string, ...string[]]),
    comentario: z.string().trim().min(3, "Registra el motivo del cambio"),
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await changeContractState(id, parsed.data.estado, session.username, parsed.data.comentario);
  } catch (error) {
    return { error: (error as Error).message };
  }
  revalidatePath("/contratos");
  revalidatePath(`/contratos/${id}`);
  return { ok: "Estado actualizado y registrado en el historial" };
  });
}
export async function saveSignedContractEvidenceAction(id: string, fd: FormData): Promise<FormState> {
  const session = await requireSession(["asesor"]);
  return withSessionTenant(session, async () => {
  const contract = await getContract(id);
  if (!contract || contract.asesor !== session.username) return { error: "No se encontró el contrato o no tienes acceso para actualizarlo." };
  if (contract.estado !== "firmado") return { error: "Solo puedes adjuntar fotografías cuando el contrato está aprobado." };
  if (isSignedEvidenceSubmissionLocked(contract)) return { error: "El respaldo está bloqueado. Solicita a Legal o Administración que habilite un reemplazo." };

  const sessionId = String(fd.get("sessionId") ?? "");
  if (!isEvidenceIdentifier(sessionId)) return { error: "La sesión de carga venció. Selecciona nuevamente las fotografías." };
  let evidenceIds: string[];
  try {
    const submitted = JSON.parse(String(fd.get("evidenceIds") ?? "[]")) as unknown;
    if (!Array.isArray(submitted) || submitted.some((value) => typeof value !== "string")) throw new Error();
    evidenceIds = submitted;
  } catch {
    return { error: "No se pudo verificar la lista de fotografías. Vuelve a seleccionarlas." };
  }
  if (evidenceIds.length < 1 || evidenceIds.length > MAX_CONTRACT_EVIDENCE_IMAGES || new Set(evidenceIds).size !== evidenceIds.length || evidenceIds.some((value) => !isEvidenceIdentifier(value))) {
    return { error: `Selecciona entre 1 y ${MAX_CONTRACT_EVIDENCE_IMAGES} fotografías válidas.` };
  }
  if ((contract.evidenciasFirmadas?.length ?? 0) + evidenceIds.length > MAX_CONTRACT_EVIDENCE_IMAGES) {
    return { error: `El contrato admite ${MAX_CONTRACT_EVIDENCE_IMAGES} fotografías firmadas en total.` };
  }
  const replacementsPending = contract.signedEvidenceReplacementsPending ?? 0;
  if (replacementsPending > 0 && evidenceIds.length !== replacementsPending) {
    return { error: `Legal o Administración solicitó reemplazar ${replacementsPending} fotografía${replacementsPending === 1 ? "" : "s"}. Carga esa cantidad para completar la revisión.` };
  }

  let evidences;
  try {
    evidences = await finalizeStagedContractEvidence(session.officeId!, session.username, sessionId, id, evidenceIds, { minFiles: 1, minImages: 1, maxImages: MAX_CONTRACT_EVIDENCE_IMAGES, signed: true });
    await submitSignedContractEvidence(id, evidences, session.username, session.name);
  } catch (error) {
    if (evidences) await Promise.all(evidences.map((evidence) => deleteSignedContractEvidenceFile(session.officeId!, session.username, id, evidence).catch(() => undefined)));
    return { error: error instanceof Error ? error.message : "No se pudieron guardar las fotografías firmadas." };
  }
  revalidatePath(`/contratos/${id}`);
  revalidatePath("/contratos");
  return { ok: "Las fotografías quedaron guardadas y la carga se bloqueó hasta la revisión de Legal o Administración." };
  });
}
export async function markSignedContractNotificationReadAction(id: string) {
  const session = await requireSession(["asesor"]);
  return withSessionTenant(session, async () => {
  await markSignedContractNotificationAsRead(id, session.username);
  revalidatePath("/contratos");
  });
}
export async function markAdvisorReviewNotificationReadAction(id: string) {
  const session = await requireSession(["asesor"]);
  return withSessionTenant(session, async () => {
  await markAdvisorReviewNotificationAsRead(id, session.username);
  revalidatePath("/dashboard");
  });
}
export async function uploadContractTemplateAction(officeId: string | undefined, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["legal", "admin", "administrativo"]);
  if (session.officeId !== officeId) return { error: "La oficina activa cambió. Abre de nuevo la página de plantillas." };
  return withSessionTenant(session, async () => {
  const type = String(fd.get("tipo") ?? "");
  const sourceId = String(fd.get("versionOrigen") ?? "").trim();
  const sourceVersion = sourceId ? await getTemplateVersion(sourceId) : null;
  if (sourceId && (!sourceVersion || sourceVersion.tipo !== type)) {
    return { error: "La versión base no existe o no corresponde a este modelo de contrato." };
  }
  const file = fd.get("archivo");
  if (!(file instanceof File) || file.size === 0) return { error: "Selecciona un archivo Word (.docx)." };
  if (!file.name.toLowerCase().endsWith(".docx")) return { error: "El archivo debe tener formato .docx." };
  if (file.size > 5 * 1024 * 1024) return { error: "El archivo no puede superar 5 MB." };

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer[0] !== 0x50 || buffer[1] !== 0x4b) return { error: "El archivo no parece ser un documento Word válido." };
    const inspect = new InspectModule();
    const document = new Docxtemplater(new PizZip(buffer), {
      modules: [inspect],
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: "{{", end: "}}" },
    });
    void document;
    const tags = [...new Set(inspect.getAllStructuredTags().filter((part) => part.type === "placeholder").map((part) => part.value))];
    if (!tags.length) return { error: "La plantilla no contiene marcadores. Usa marcadores como {{owner1.fullName}}." };
    const typeDefinition = CONTRACT_TYPES.find((item) => item.id === type && item.templateBased);
    if (!typeDefinition) return { error: "Selecciona uno de los cuatro modelos de exclusividad." };
    const supported = new Set([
      "owner1.fullName", "owner1.identityNumber", "owner1.identityClause", "owner1.identityLabel", "owner1.identityIssuedIn", "owner1.address", "owner1.email", "owner1.whatsapp",
      "owner2.fullName", "owner2.identityNumber", "owner2.identityClause", "owner2.identityLabel", "owner2.identityIssuedIn", "owner2.address", "owner2.email", "owner2.whatsapp",
      "owners",
      "property.reference", "property.name", "property.class", "property.activity", "property.department", "property.province",
      "property.municipality", "property.hectares", "property.executorialTitle", "property.cadastralPlan", "property.registry",
      "property.cadastralCertificate", "property.zone", "property.uv", "property.block", "property.lot", "property.type", "property.address",
      "property.landArea", "property.builtArea", "property.bedroomCount", "property.suiteCount", "property.otherDetails", "property.liens",
      "advisor.fullName", "advisor.identityNumber", "advisor.identityIssuedIn", "advisor.address", "advisor.mobile", "advisor.whatsapp", "advisor.email",
      "contract.id", "contract.type", "contract.amount", "contract.amountNumeric", "contract.amountInWords", "contract.amountPerHectare",
      "contract.currency", "contract.currencyName", "contract.currencySymbol", "contract.date", "contract.dateRaw", "contract.validityNumeric", "contract.validityUnit", "contract.validityInWords", "contract.expirationDate", "contract.commission", "contract.status", "client.name", "client.document",
      "propertyName", "amount", "currency", "currencyName", "currencySymbol", "date",
      ...typeDefinition.extras.map((field) => `extras.${field.key}`),
    ]);
    const unsupported = tags.filter((tag) => !supported.has(tag));
    if (unsupported.length) return { error: `Marcadores sin correspondencia para este modelo: ${unsupported.map((tag) => `{{${tag}}}`).join(", ")}` };
    if (sourceVersion) {
      const ownerTags = new Set([
        "owner1.fullName", "owner1.identityNumber", "owner1.identityClause", "owner1.identityLabel", "owner1.identityIssuedIn", "owner1.address", "owner1.email", "owner1.whatsapp",
        "owner2.fullName", "owner2.identityNumber", "owner2.identityClause", "owner2.identityLabel", "owner2.identityIssuedIn", "owner2.address", "owner2.email", "owner2.whatsapp",
      ]);
      const replacedByOwnersList = tags.includes("owners");
      const removed = sourceVersion.tags.filter((tag) => {
        if (tags.includes(tag) || (replacedByOwnersList && ownerTags.has(tag))) return false;
        const clause = /^(owner[12])\.(?:identityNumber|identityIssuedIn)$/.exec(tag);
        return !(clause && tags.includes(`${clause[1]}.identityClause`));
      });
      if (removed.length) return { error: `La revisión debe conservar los marcadores de la versión base: ${removed.map((tag) => `{{${tag}}}`).join(", ")}` };
    }
    await createTemplateVersion({ tipo: type, fileName: file.name, contentBase64: buffer.toString("base64"), tags, uploadedBy: session.username });
    revalidatePath("/plantillas");
    return { ok: sourceVersion ? `Nueva versión creada como borrador. Se conservaron los marcadores de la versión ${sourceVersion.version}; revísala y actívala cuando esté aprobada.` : `Plantilla cargada. Se detectaron ${tags.length} marcadores; quedó como borrador para revisión legal.` };
  } catch (error) {
    return { error: `No se pudo leer la plantilla Word: ${(error as Error).message}` };
  }
  });
}
export async function saveHtmlContractTemplateAction(officeId: string | undefined, _: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["legal", "admin", "administrativo"]);
  if (session.officeId !== officeId) return { error: "La oficina activa cambió. Abre de nuevo la página de plantillas." };
  return withSessionTenant(session, async () => {
  const tipo = String(fd.get("tipo") ?? "");
  const sourceId = String(fd.get("versionOrigen") ?? "").trim();
  const sourceVersion = sourceId ? await getTemplateVersion(sourceId) : null;
  const htmlContent = String(fd.get("htmlContent") ?? "").trim();
  const htmlStyles = String(fd.get("htmlStyles") ?? "").trim();
  const headerLogoLeft = String(fd.get("headerLogoLeft") ?? "").trim();
  const headerLogoRight = String(fd.get("headerLogoRight") ?? "").trim();
  if (sourceId && (!sourceVersion || sourceVersion.tipo !== tipo)) return { error: "La plantilla base no existe o corresponde a otro tipo de contrato." };
  if (Buffer.byteLength(htmlContent, "utf8") + Buffer.byteLength(htmlStyles, "utf8") + Buffer.byteLength(headerLogoLeft, "utf8") + Buffer.byteLength(headerLogoRight, "utf8") > 1_500_000) return { error: "El HTML, los estilos y las imágenes no pueden superar 1.5 MB en total." };
  if (!htmlContent || !/<[a-z][\s\S]*>/i.test(htmlContent)) return { error: "Escribe o convierte el contenido del contrato a HTML antes de guardar." };

  for (const [label, dataUrl] of [["izquierdo", headerLogoLeft], ["derecho", headerLogoRight]] as const) {
    if (!dataUrl) continue;
    const match = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) return { error: `El logotipo ${label} debe ser PNG, JPG o WebP válido.` };
    const imageBytes = Buffer.from(match[2], "base64");
    if (imageBytes.length > 300 * 1024) return { error: `El logotipo ${label} no puede superar 300 KB.` };
    const validSignature = match[1] === "png"
      ? imageBytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      : match[1] === "jpeg"
        ? imageBytes[0] === 0xff && imageBytes[1] === 0xd8 && imageBytes[2] === 0xff
        : imageBytes.subarray(0, 4).toString("ascii") === "RIFF" && imageBytes.subarray(8, 12).toString("ascii") === "WEBP";
    if (!validSignature) return { error: `El archivo del logotipo ${label} no coincide con su formato de imagen.` };
  }

  const typeDefinition = CONTRACT_TYPES.find((item) => item.id === tipo && item.templateBased);
  if (!typeDefinition) return { error: "Selecciona uno de los cuatro modelos de exclusividad." };
  const supported = new Set([
    "owner1.fullName", "owner1.identityNumber", "owner1.identityClause", "owner1.identityLabel", "owner1.identityIssuedIn", "owner1.address", "owner1.email", "owner1.whatsapp",
    "owner2.fullName", "owner2.identityNumber", "owner2.identityClause", "owner2.identityLabel", "owner2.identityIssuedIn", "owner2.address", "owner2.email", "owner2.whatsapp",
    "owners", "number", "fullName", "identityNumber", "identityClause", "identityLabel", "ownerDesignation", "identityIssuedIn", "address", "email", "whatsapp", "separator",
    "property.reference", "property.name", "property.class", "property.activity", "property.department", "property.province",
    "property.municipality", "property.hectares", "property.executorialTitle", "property.cadastralPlan", "property.registry",
    "property.cadastralCertificate", "property.zone", "property.uv", "property.block", "property.lot", "property.type", "property.address",
    "property.landArea", "property.builtArea", "property.bedroomCount", "property.suiteCount", "property.otherDetails", "property.liens",
    "advisor.fullName", "advisor.identityNumber", "advisor.identityIssuedIn", "advisor.address", "advisor.mobile", "advisor.whatsapp", "advisor.email",
    "contract.id", "contract.type", "contract.amount", "contract.amountNumeric", "contract.amountInWords", "contract.amountPerHectare",
    "contract.currency", "contract.currencyName", "contract.currencySymbol", "contract.date", "contract.dateRaw", "contract.validityNumeric", "contract.validityUnit", "contract.validityInWords", "contract.expirationDate", "contract.commission", "contract.status",
    "client.name", "client.document", "propertyName", "amount", "currency", "currencyName", "currencySymbol", "date",
    ...typeDefinition.extras.map((field) => `extras.${field.key}`),
  ]);
  const { tags, unsupported } = validateHtmlTemplateMarkers(htmlContent, supported);
  if (unsupported.length) return { error: `Marcadores HTML sin correspondencia para este modelo: ${unsupported.map((tag) => `{{${tag}}}`).join(", ")}` };
  if (!tags.length) return { error: "Incluye marcadores del contrato para vincular los datos registrados por el asesor." };

  try {
    const templateVersions = await listTemplateVersions(tipo);
    const sourceWordVersion = sourceVersion?.sourceDocxVersionId || sourceVersion?.contentBase64
      ? null
      : templateVersions
        .filter((item) => item.version < (sourceVersion?.version ?? Number.POSITIVE_INFINITY) && item.contentBase64 && !item.htmlContent)
        .sort((a, b) => b.version - a.version)[0];
    const sourceDocxVersionId = sourceVersion?.sourceDocxVersionId ?? (sourceVersion?.contentBase64 ? sourceVersion.id : sourceWordVersion?.id);
    const sourceDocxFileName = sourceVersion?.sourceDocxFileName
      ?? (sourceVersion?.contentBase64 ? sourceVersion.fileName : undefined)
      ?? sourceWordVersion?.fileName;
    const version = await createTemplateVersion({
      tipo,
      fileName: sourceVersion?.fileName.replace(/\.docx$/i, ".html") ?? `Contrato ${typeDefinition.label}.html`,
      htmlContent,
      htmlStyles,
      sourceDocxVersionId,
      sourceDocxFileName,
      headerLogoLeft: headerLogoLeft || undefined,
      headerLogoRight: headerLogoRight || undefined,
      format: "html",
      tags,
      uploadedBy: session.username,
    });
    revalidatePath("/plantillas");
    return { ok: `Nueva versión HTML v${version.version} creada como borrador. Revísala y actívala para usarla en contratos nuevos.` };
  } catch (error) {
    return { error: (error as Error).message };
  }
  });
}
export async function activateContractTemplateAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["legal", "admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const id = String(fd.get("id") ?? "");
  if (!id) return { error: "No se indicó la versión que se activará." };
  try {
    const version = await activateTemplateVersion(id, session.username);
    revalidatePath("/plantillas");
    revalidatePath("/contratos/nuevo");
    return { ok: `Versión ${version.version} activada para ${version.tipo}.` };
  } catch (error) {
    return { error: (error as Error).message };
  }
  });
}
export async function deleteContractTemplateAction(_: FormState, fd: FormData): Promise<FormState> {
  const session = await requireSession(["legal", "admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const id = String(fd.get("id") ?? "").trim();
  if (!id) return { error: "No se indicó la versión que se eliminará." };
  try {
    const version = await getTemplateVersion(id);
    if (!version) return { error: "La versión ya no existe o fue eliminada." };
    if (version.status === "activa") return { error: "No se puede eliminar la versión activa. Activa otra versión primero." };
    const templateVersions = await listTemplateVersions(version.tipo);
    if (templateVersions.some((item) => item.sourceDocxVersionId === id)) {
      return { error: "Esta versión Word es la fuente de una plantilla HTML y se conserva para que la descarga Word siga disponible." };
    }
    const contracts = await listContracts();
    if (contracts.some((contract) => contract.templateVersionId === id)) {
      return { error: "Esta versión está asociada a contratos existentes y se conserva para mantener su vista previa y descarga." };
    }
    await deleteTemplateVersion(id);
    revalidatePath("/plantillas");
    return { ok: `Se eliminó la versión ${version.version} de ${version.tipo}.` };
  } catch (error) {
    return { error: (error as Error).message };
  }
  });
}

export async function readHeaderNotificationAction(officeId: string, id: string) {
  const session = await requireSession();
  try {
    const result = await readHeaderNotification(session, officeId, id);
    revalidatePath("/", "layout");
    return result;
  } catch {
    return { error: "No se pudo marcar el aviso como leído. Vuelve a intentarlo." };
  }
}
