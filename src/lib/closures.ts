import { redis } from "./redis";
import { getLatestAdvisorReview } from "./closure-presentation";

export type ClosureStatus = "pendiente_revision" | "observado" | "verificado" | "rechazado" | "anulado";
export type ClosureType = "VENTA" | "ALQUILER" | "ANTICRÉTICO";
export type ClosureRegistrationRole = "CAPTADOR" | "COLOCADOR" | "AMBOS";
export type ClosureCalculationType = "INDIVIDUAL" | "TEAM";
export type ClosureEvidence = {
  storageKey: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
};
export type ClosureStatusChange = { status: ClosureStatus; notes?: string; changedAt: string; changedBy: string };

export type Closure = {
  id: string;
  officeId: string;
  propertyId: string;
  registrationRole: ClosureRegistrationRole;
  closingDate: string;
  captadorUsername: string;
  captadorName: string;
  captadorOffice?: string;
  captadorPhone?: string;
  captadorExternal?: boolean;
  colocadorUsername: string;
  colocadorName: string;
  colocadorOffice?: string;
  colocadorPhone?: string;
  colocadorExternal?: boolean;
  propertyAddress: string;
  propertyType?: string;
  propertyTitle?: string;
  propertyUrl?: string;
  transactionType: ClosureType;
  transactionAmount: number;
  transactionCurrency?: "BOB" | "USD";
  commissionBasePercent?: number;
  commissionBaseAmount?: number;
  commissionAmount: number;
  nationalOfficePercent: number;
  localOfficePercent: number;
  nationalOfficePayment: number;
  localOfficePayment: number;
  advisorCategoryPercent: number;
  advisorPayment: number;
  calculationType?: ClosureCalculationType;
  categoryIdSnapshot?: string;
  categoryNameSnapshot?: string;
  teamIdSnapshot?: string;
  teamNameSnapshot?: string;
  teamLeaderUsernameSnapshot?: string;
  teamLeaderNameSnapshot?: string;
  teamOfficePercent?: number;
  teamLeaderPercent?: number;
  teamLeaderPayment?: number;
  exchangeRate: number;
  ownerName: string;
  ownerPhone: string;
  clientName: string;
  clientPhone: string;
  exclusive: boolean;
  paymentReceipt?: ClosureEvidence;
  officeReceipt?: ClosureEvidence;
  teamLeaderReceipt?: ClosureEvidence;
  commissionAccountSnapshot?: { bank: string; account: string; holder: string; taxId: string };
  rejectionReason?: string;
  advisorReviewReadAt?: string;
  receiptReplacementRequired?: boolean;
  status: ClosureStatus;
  registeredBy: string;
  registeredByName: string;
  createdAt: string;
  createdAtBolivia: string;
  updatedAt: string;
  history: ClosureStatusChange[];
};

export type ClosureDeclarationInput = Pick<Closure,
  | "propertyId" | "registrationRole" | "closingDate" | "captadorUsername" | "captadorName" | "captadorOffice" | "captadorPhone" | "captadorExternal"
  | "colocadorUsername" | "colocadorName" | "colocadorOffice" | "colocadorPhone" | "colocadorExternal" | "propertyAddress" | "propertyType" | "propertyTitle" | "propertyUrl"
  | "transactionType" | "transactionAmount" | "exchangeRate" | "ownerName" | "ownerPhone" | "clientName" | "clientPhone" | "exclusive"
> & Required<Pick<Closure, "transactionCurrency">> & Pick<Closure, "paymentReceipt" | "officeReceipt" | "teamLeaderReceipt" | "commissionAccountSnapshot">;

const allKey = "closures:all";
const recordKey = (id: string) => `closure:${id}`;
const validId = (id: string) => /^[a-f0-9-]{36}$/i.test(id);

function rolesOverlap(existing: ClosureRegistrationRole, incoming: ClosureRegistrationRole) {
  return existing === "AMBOS" || incoming === "AMBOS" || existing === incoming;
}

export async function listClosures() {
  const ids = await redis.zrange<string[]>(allKey, 0, -1, { rev: true });
  if (!ids.length) return [];
  const records = await redis.mget<(Closure | null)[]>(...ids.map(recordKey));
  return records.filter((record): record is Closure => Boolean(record)).map(normalizeClosure);
}

function normalizeClosure(record: Closure): Closure {
  const legacy = record as unknown as Omit<Closure, "status" | "history"> & { status: string; history?: { status: string; changedAt: string; changedBy: string; notes?: string }[] } & {
    date?: string; transactionId?: string; type?: string; captador?: string; colocador?: string;
    clientPhone?: string; amount?: number; exchangeRate?: number; exclusivity?: string;
    notes?: string; createdBy?: string; updatedBy?: string;
  };
  if (legacy.propertyId && legacy.transactionType) return record;
  const status: ClosureStatus = legacy.status === "verificado" ? "verificado" : legacy.status === "observado" ? "observado" : legacy.status === "anulado" ? "anulado" : legacy.status === "rechazado" ? "rechazado" : "pendiente_revision";
  const changedAt = legacy.createdAt ?? new Date().toISOString();
  return {
    ...legacy,
    propertyId: legacy.transactionId ?? legacy.id,
    registrationRole: legacy.colocador ? "AMBOS" : "CAPTADOR",
    closingDate: legacy.date ?? changedAt.slice(0, 10),
    captadorUsername: legacy.createdBy ?? legacy.registeredBy ?? "",
    captadorName: legacy.captador ?? legacy.registeredByName ?? legacy.createdBy ?? "Asesor",
    colocadorUsername: legacy.colocador ? legacy.createdBy ?? legacy.registeredBy ?? "" : "",
    colocadorName: legacy.colocador ?? "No asignado",
    propertyAddress: legacy.propertyAddress ?? "Dirección no registrada",
    transactionType: (legacy.type?.toUpperCase() === "ANTICRETICO" ? "ANTICRÉTICO" : legacy.type?.toUpperCase() === "ALQUILER" ? "ALQUILER" : "VENTA"),
    transactionAmount: legacy.amount ?? 0,
    commissionAmount: 0,
    nationalOfficePercent: 0,
    localOfficePercent: 0,
    nationalOfficePayment: 0,
    localOfficePayment: 0,
    advisorCategoryPercent: 0,
    advisorPayment: 0,
    exchangeRate: legacy.exchangeRate ?? 1,
    ownerName: legacy.clientName ?? "No registrado",
    ownerPhone: legacy.clientPhone ?? "",
    clientName: legacy.clientName ?? "No registrado",
    clientPhone: legacy.clientPhone ?? "",
    exclusive: Boolean(legacy.exclusivity),
    status,
    rejectionReason: legacy.notes,
    registeredBy: legacy.createdBy ?? legacy.registeredBy ?? "",
    registeredByName: legacy.registeredByName ?? legacy.createdBy ?? "Usuario anterior",
    createdAt: changedAt,
    createdAtBolivia: legacy.createdAtBolivia ?? changedAt,
    updatedAt: legacy.updatedAt ?? changedAt,
    history: (legacy.history ?? []).map((entry) => ({ ...entry, status: entry.status === "verificado" ? "verificado" : entry.status === "observado" ? "observado" : entry.status === "anulado" ? "anulado" : entry.status === "pendiente" || entry.status === "pendiente_revision" ? "pendiente_revision" : "rechazado" })),
  };
}

export async function getClosure(id: string) {
  if (!validId(id)) return null;
  const record = await redis.get<Closure>(recordKey(id));
  return record ? normalizeClosure(record) : null;
}

export async function createClosure(input: ClosureDeclarationInput, officeId: string, by: string, byName: string, commission: Pick<Closure, "commissionAmount" | "nationalOfficePercent" | "localOfficePercent" | "nationalOfficePayment" | "localOfficePayment" | "advisorCategoryPercent" | "advisorPayment" | "calculationType" | "categoryIdSnapshot" | "categoryNameSnapshot" | "teamIdSnapshot" | "teamNameSnapshot" | "teamLeaderUsernameSnapshot" | "teamLeaderNameSnapshot" | "teamOfficePercent" | "teamLeaderPercent" | "teamLeaderPayment" | "commissionBasePercent" | "commissionBaseAmount">, id = crypto.randomUUID()) {
  const existing = await listClosures();
  const duplicate = existing.find((closure) => closure.propertyId === input.propertyId && closure.status !== "rechazado" && rolesOverlap(closure.registrationRole, input.registrationRole));
  if (duplicate) throw new Error(`Ya existe una declaratoria activa para el inmueble ${input.propertyId} con ese rol.`);

  const now = new Date();
  const nowIso = now.toISOString();
  const closure: Closure = {
    ...input,
    id,
    officeId,
    ...commission,
    status: "pendiente_revision",
    registeredBy: by,
    registeredByName: byName,
    createdAt: nowIso,
    createdAtBolivia: new Intl.DateTimeFormat("sv-SE", { timeZone: "America/La_Paz", dateStyle: "short", timeStyle: "medium" }).format(now).replace(" ", "T"),
    updatedAt: nowIso,
    history: [{ status: "pendiente_revision", changedAt: nowIso, changedBy: by }],
  };
  await redis.set(recordKey(id), closure);
  await redis.zadd(allKey, { score: now.getTime(), member: id });
  return closure;
}

export function hasRequiredClosureReceipts(closure: Pick<Closure, "calculationType" | "paymentReceipt" | "officeReceipt" | "teamLeaderReceipt">) {
  return closure.calculationType === "TEAM"
    ? Boolean(closure.officeReceipt && closure.teamLeaderReceipt)
    : Boolean(closure.paymentReceipt);
}

export async function updateClosureStatus(id: string, status: ClosureStatus, notes: string | undefined, by: string, receiptReplacementRequired = false) {
  const current = await getClosure(id);
  if (!current) throw new Error("No se encontró la declaratoria de cierre.");
  if (!["pendiente_revision", "observado"].includes(current.status) || !["observado", "verificado", "rechazado", "anulado"].includes(status)) {
    throw new Error("Este cierre ya no admite cambios de estado.");
  }
  if (status === "verificado" && !hasRequiredClosureReceipts(current)) {
    throw new Error(current.calculationType === "TEAM"
      ? "No se puede verificar un cierre Team: faltan los comprobantes de oficina o Team Leader."
      : "No se puede verificar el cierre: falta el comprobante de pago.");
  }
  if (["observado", "rechazado", "anulado"].includes(status) && !notes?.trim()) throw new Error("Debes indicar el motivo para el asesor.");
  const now = new Date().toISOString();
  const cleanNotes = notes?.trim() || undefined;
  const next: Closure = {
    ...current,
    status,
    rejectionReason: status === "verificado" ? undefined : cleanNotes,
    receiptReplacementRequired: status === "observado" && receiptReplacementRequired,
    advisorReviewReadAt: undefined,
    updatedAt: now,
    history: [...current.history, { status, ...(cleanNotes ? { notes: cleanNotes } : {}), changedAt: now, changedBy: by }],
  };
  await redis.set(recordKey(id), next);
  return next;
}

export async function updateClosureContactDetails(id: string, contacts: Pick<Closure, "ownerName" | "ownerPhone" | "clientName" | "clientPhone">) {
  const current = await getClosure(id);
  if (!current) throw new Error("No se encontró la declaratoria de cierre.");
  if (!["pendiente_revision", "observado"].includes(current.status)) {
    throw new Error("Los datos solo se pueden completar mientras el cierre esté pendiente u observado.");
  }
  const next: Closure = { ...current, ...contacts, updatedAt: new Date().toISOString() };
  await redis.set(recordKey(id), next);
  return next;
}

export function listUnreadClosureReviewNotifications(closures: Closure[], username: string) {
  return closures
    .filter((closure) => closure.registeredBy === username)
    .filter((closure) => {
      const review = getLatestAdvisorReview(closure);
      return Boolean(review && closure.advisorReviewReadAt !== review.changedAt);
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function markClosureReviewNotificationAsRead(id: string, username: string) {
  const current = await getClosure(id);
  if (!current || current.registeredBy !== username) return;
  const review = getLatestAdvisorReview(current);
  if (!review || current.advisorReviewReadAt === review.changedAt) return;
  await redis.set(recordKey(id), { ...current, advisorReviewReadAt: review.changedAt });
}

export async function resubmitObservedClosure(id: string, by: string, changes: Pick<Closure, "closingDate" | "transactionAmount" | "exchangeRate" | "ownerName" | "ownerPhone" | "clientName" | "clientPhone" | "exclusive"> & Partial<Pick<Closure, "paymentReceipt" | "officeReceipt" | "teamLeaderReceipt">>, commission: Pick<Closure, "commissionAmount" | "nationalOfficePercent" | "localOfficePercent" | "nationalOfficePayment" | "localOfficePayment" | "advisorCategoryPercent" | "advisorPayment" | "calculationType" | "teamOfficePercent" | "teamLeaderPercent" | "teamLeaderPayment" | "commissionBasePercent" | "commissionBaseAmount">) {
  const current = await getClosure(id);
  if (!current || current.registeredBy !== by) throw new Error("No se encontró el cierre observado de tu cuenta.");
  if (current.status !== "observado") throw new Error("Solo puedes corregir cierres que estén observados.");
  const now = new Date().toISOString();
  const next: Closure = {
    ...current,
    ...changes,
    ...commission,
    status: "pendiente_revision",
    rejectionReason: undefined,
    receiptReplacementRequired: false,
    updatedAt: now,
    history: [...current.history, { status: "pendiente_revision", notes: "El asesor actualizó los datos y reenvió el cierre.", changedAt: now, changedBy: by }],
  };
  await redis.set(recordKey(id), next);
  return next;
}
