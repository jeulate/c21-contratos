import { redis, runWithTenantContext } from "./redis";
import { createOfficeStorageFolder } from "./contract-evidence";
import { CONTRACT_TYPES, TEMPLATE_CONTRACT_TYPES } from "./contract-types";
import { setOfficeUsersAccess } from "./users";

export const DEFAULT_OFFICE_ID = "oficina-rita-quiroga";
const officesIndexKey = "offices:all";
const migrationKey = "platform:office-tenancy-migrated:v1";

export type Office = {
  id: string;
  name: string;
  status: "active" | "inactive";
  subscriptionEndsOn?: string;
  storagePrefix: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  closuresEnabled?: boolean;
  closuresUpdatedAt?: string;
  closuresUpdatedBy?: string;
};

const officeKey = (id: string) => `office:${id}`;
const validOfficeId = (id: string) => /^[a-z0-9-]{3,80}$/.test(id);

function isValidSubscriptionDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function getPlatformAdminUsername() {
  return (process.env.PLATFORM_ADMIN_USERNAME ?? process.env.ADMIN_USER ?? "admin").trim().toLowerCase();
}

export function isPlatformAdminUsername(username: string) {
  return username.trim().toLowerCase() === getPlatformAdminUsername();
}

function boliviaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/La_Paz", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function isOfficeAccessActive(office: Office | null) {
  return Boolean(office && office.status === "active" && (!office.subscriptionEndsOn || office.subscriptionEndsOn >= boliviaToday()));
}

async function expireOfficeSubscription(office: Office | null) {
  if (!office) return null;
  if (office.status === "active" && office.subscriptionEndsOn && office.subscriptionEndsOn < boliviaToday()) {
    const expired: Office = { ...office, status: "inactive", updatedAt: new Date().toISOString(), updatedBy: "system" };
    await redis.global.set(officeKey(office.id), expired);
    await setOfficeUsersAccess(office.id, false, getPlatformAdminUsername());
    return expired;
  }
  if (office.status === "inactive") await setOfficeUsersAccess(office.id, false, getPlatformAdminUsername());
  return office;
}

export async function getOffice(id: string) {
  if (!validOfficeId(id)) return null;
  return expireOfficeSubscription(await redis.global.get<Office>(officeKey(id)));
}

export async function listOffices() {
  const ids = await redis.global.smembers(officesIndexKey);
  if (!ids.length) return [];
  const offices = await redis.global.mget<(Office | null)[]>(...ids.map(officeKey));
  const synchronized = await Promise.all(offices.map(expireOfficeSubscription));
  return synchronized.filter((office): office is Office => Boolean(office)).sort((a, b) => a.name.localeCompare(b.name));
}

export async function createOffice(input: { name: string; subscriptionEndsOn?: string }, by: string) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 100) throw new Error("El nombre de la oficina debe tener entre 3 y 100 caracteres.");
  if (input.subscriptionEndsOn && !isValidSubscriptionDate(input.subscriptionEndsOn)) throw new Error("La fecha de suscripción no es válida.");
  const existing = await listOffices();
  if (existing.some((office) => office.name.toLocaleLowerCase("es") === name.toLocaleLowerCase("es"))) {
    throw new Error("Ya existe una oficina con ese nombre.");
  }
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "oficina";
  const id = `${slug}-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const office: Office = {
    id,
    name,
    status: "active",
    ...(input.subscriptionEndsOn ? { subscriptionEndsOn: input.subscriptionEndsOn } : {}),
    storagePrefix: `offices/${id}`,
    createdAt: now,
    createdBy: by,
    updatedAt: now,
    updatedBy: by,
  };
  await createOfficeStorageFolder(office);
  await Promise.all([redis.global.set(officeKey(id), office), redis.global.sadd(officesIndexKey, id)]);
  return office;
}

export async function updateOfficeSubscription(id: string, input: { status: Office["status"]; subscriptionEndsOn?: string }, by: string) {
  const office = await getOffice(id);
  if (!office) throw new Error("No se encontró la oficina.");
  if (input.subscriptionEndsOn && !isValidSubscriptionDate(input.subscriptionEndsOn)) throw new Error("La fecha de suscripción no es válida.");
  const status = input.status === "active" && input.subscriptionEndsOn && input.subscriptionEndsOn < boliviaToday()
    ? "inactive"
    : input.status;
  const next: Office = {
    ...office,
    status,
    subscriptionEndsOn: input.subscriptionEndsOn || undefined,
    updatedAt: new Date().toISOString(),
    updatedBy: by,
  };
  await redis.global.set(officeKey(id), next);
  await setOfficeUsersAccess(id, status === "active", getPlatformAdminUsername());
  return next;
}

export async function renameOffice(id: string, inputName: string, by: string) {
  const office = await getOffice(id);
  if (!office) throw new Error("No se encontró la oficina.");
  const name = inputName.trim().replace(/\s+/g, " ");
  if (name.length < 3 || name.length > 100) throw new Error("El nombre de la oficina debe tener entre 3 y 100 caracteres.");
  const existing = await listOffices();
  if (existing.some((item) => item.id !== id && item.name.toLocaleLowerCase("es") === name.toLocaleLowerCase("es"))) {
    throw new Error("Ya existe otra oficina con ese nombre.");
  }
  const next: Office = { ...office, name, updatedAt: new Date().toISOString(), updatedBy: by };
  await redis.global.set(officeKey(id), next);
  return next;
}

/** Feature flags belong to the platform tenant directory and are never user-editable. */
export async function setOfficeClosuresEnabled(id: string, enabled: boolean, by: string) {
  const office = await getOffice(id);
  if (!office) throw new Error("No se encontró la oficina.");
  if (enabled && !isOfficeAccessActive(office)) throw new Error("Activa la oficina y su suscripción antes de habilitar Gestión de cierres.");
  const next: Office = {
    ...office,
    closuresEnabled: enabled,
    closuresUpdatedAt: new Date().toISOString(),
    closuresUpdatedBy: by,
    updatedAt: new Date().toISOString(),
    updatedBy: by,
  };
  await redis.global.set(officeKey(id), next);
  return next;
}

/**
 * Assigns existing records to the first office once, preserving current production data.
 * All tenant-owned Redis keys are copied into the new office namespace before normal access.
 */
export async function ensureOfficeTenancyInitialized() {
  if (await redis.global.get<boolean>(migrationKey)) return;

  let office = await getOffice(DEFAULT_OFFICE_ID);
  if (!office) {
    const now = new Date().toISOString();
    office = {
      id: DEFAULT_OFFICE_ID,
      name: "Oficina Rita Quiroga",
      status: "active",
      storagePrefix: `offices/${DEFAULT_OFFICE_ID}`,
      createdAt: now,
      createdBy: "system",
      updatedAt: now,
      updatedBy: "system",
    };
    await createOfficeStorageFolder(office);
    await Promise.all([redis.global.set(officeKey(DEFAULT_OFFICE_ID), office), redis.global.sadd(officesIndexKey, DEFAULT_OFFICE_ID)]);
  }

  const usernames = await redis.global.smembers("users:all");
  const existingUsers = await redis.global.mget<(Record<string, unknown> | null)[]>(...usernames.map((username) => `user:${username.toLowerCase()}`));
  await Promise.all(existingUsers.map((user, index) => user && !user.officeId
    ? redis.global.set(`user:${usernames[index].toLowerCase()}`, { ...user, officeId: DEFAULT_OFFICE_ID })
    : Promise.resolve()));

  const contractIds = await redis.global.zrange<string[]>("contracts:all", 0, -1);
  const contracts = await redis.global.mget<(Record<string, unknown> | null)[]>(...contractIds.map((id) => `contract:${id}`));
  await runWithTenantContext(DEFAULT_OFFICE_ID, async () => {
    await Promise.all(contracts.map((contract, index) => {
      if (!contract) return Promise.resolve();
      return redis.set(`contract:${contractIds[index]}`, { ...contract, officeId: DEFAULT_OFFICE_ID });
    }));
  });

  // Copy the global contract indexes and their per-advisor indexes into the first office.
  await runWithTenantContext(DEFAULT_OFFICE_ID, async () => {
    for (const [index, id] of contractIds.entries()) {
      const contract = contracts[index];
      if (!contract) continue;
      const score = Date.parse(String(contract.createdAt ?? "")) || Date.now();
      await redis.zadd("contracts:all", { score, member: id });
      if (typeof contract.asesor === "string") await redis.zadd(`contracts:by:${contract.asesor}`, { score, member: id });
    }
  });

  // Copy templates and configuration so the current office keeps its behavior and history.
  await runWithTenantContext(DEFAULT_OFFICE_ID, async () => {
    for (const { id: type } of TEMPLATE_CONTRACT_TYPES) {
      const index = `contract-templates:${type}`;
      const ids = await redis.global.zrange<string[]>(index, 0, -1);
      const versions = await redis.global.mget<(Record<string, unknown> | null)[]>(...ids.map((id) => `contract-template:${id}`));
      await Promise.all(ids.map((id, i) => versions[i] ? redis.set(`contract-template:${id}`, versions[i]) : Promise.resolve()));
      for (const id of ids) await redis.zadd(index, { score: Date.now(), member: id });
      const activeId = await redis.global.get<string>(`contract-template-active:${type}`);
      if (activeId) await redis.set(`contract-template-active:${type}`, activeId);
    }

    const settingKeys = [
      "currencies:catalog", "currencies:advisor-change-enabled", "dashboard:exchange-rate-bob-usd",
      "contract-form-options:property-types", "contract-form-options:identity-cities",
      "contract-form-options:country-calling-codes", "contract-form-options:validity-units",
      "contract-print-settings",
      "contract-types:enabled",
      ...CONTRACT_TYPES.map(({ id }) => `contract-currency:${id}`),
    ];
    for (const key of settingKeys) {
      const value = await redis.global.get<unknown>(key);
      if (value !== null) await redis.set(key, value);
    }

    for (const username of usernames) {
      for (const key of [
        `contract-notifications:signed:read:${username}`,
        `contract-notifications:review-status:read:${username}`,
      ]) {
        const ids = await redis.global.smembers(key);
        for (const id of ids) await redis.sadd(key, id);
      }
    }
  });

  await redis.global.set(migrationKey, true);
}
