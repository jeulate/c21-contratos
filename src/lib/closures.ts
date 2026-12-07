import { redis } from "./redis";

export type ClosureStatus = "pendiente" | "verificado" | "observado" | "anulado";
export type ClosureType = "venta" | "alquiler" | "anticretico";
export type ClosureStatusChange = { status: ClosureStatus; notes?: string; changedAt: string; changedBy: string };

/** Closure data is stored inside the authenticated office's Redis namespace. */
export type Closure = {
  id: string;
  officeId: string;
  date: string;
  transactionId: string;
  type: ClosureType;
  propertyAddress: string;
  captador: string;
  colocador?: string;
  clientName: string;
  clientPhone?: string;
  amount: number;
  currency: "BOB" | "USD";
  commissionPercent: number;
  exchangeRate?: number;
  exclusivity?: string;
  status: ClosureStatus;
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  history: ClosureStatusChange[];
};

const allKey = "closures:all";
const recordKey = (id: string) => `closure:${id}`;
const validId = (id: string) => /^[a-f0-9-]{8,40}$/i.test(id);

export async function listClosures() {
  const ids = await redis.zrange<string[]>(allKey, 0, -1, { rev: true });
  if (!ids.length) return [];
  const records = await redis.mget<(Closure | null)[]>(...ids.map(recordKey));
  return records.filter((record): record is Closure => Boolean(record));
}

export async function getClosure(id: string) {
  if (!validId(id)) return null;
  return redis.get<Closure>(recordKey(id));
}

export async function createClosure(input: Omit<Closure, "id" | "officeId" | "status" | "createdAt" | "createdBy" | "updatedAt" | "updatedBy" | "history">, officeId: string, by: string) {
  const now = new Date().toISOString();
  const record: Closure = {
    ...input,
    id: crypto.randomUUID(),
    officeId,
    status: "pendiente",
    createdAt: now,
    createdBy: by,
    updatedAt: now,
    updatedBy: by,
    history: [{ status: "pendiente", changedAt: now, changedBy: by }],
  };
  await redis.set(recordKey(record.id), record);
  await redis.zadd(allKey, { score: Date.parse(record.date), member: record.id });
  return record;
}

export async function updateClosureStatus(id: string, status: ClosureStatus, notes: string | undefined, by: string) {
  const current = await getClosure(id);
  if (!current) throw new Error("No se encontró el cierre.");
  const now = new Date().toISOString();
  const cleanNotes = notes?.trim() || undefined;
  const next: Closure = {
    ...current,
    status,
    notes: cleanNotes,
    updatedAt: now,
    updatedBy: by,
    history: [...current.history, { status, ...(cleanNotes ? { notes: cleanNotes } : {}), changedAt: now, changedBy: by }],
  };
  await redis.set(recordKey(id), next);
  return next;
}
