import { getOffice, isOfficeAccessActive, isPlatformAdminUsername, type Office } from "./offices";
import { redis } from "./redis";
import type { User } from "./users";

export const LEGAL_OFFICE_COOKIE = "legal-office";

type Grants = { officeIds: string[]; accountCreatedAt: string; homeOfficeId: string; updatedBy: string; updatedAt: string };
const key = (username: string) => `legal-office-access:${username.toLowerCase()}`;

export function isEligibleLegalAccount(user: User) {
  return user.role === "legal" && !user.platformAdmin && !isPlatformAdminUsername(user.username);
}

export async function getLegalOfficeIds(user: User): Promise<string[]> {
  if (!isEligibleLegalAccount(user)) return [];
  const grants = await redis.global.get<Grants>(key(user.username));
  if (!grants || grants.accountCreatedAt !== user.createdAt || grants.homeOfficeId !== user.officeId) return [];
  return grants.officeIds;
}

export async function listActiveLegalOffices(user: User) {
  const offices = await Promise.all((await getLegalOfficeIds(user)).map(getOffice));
  return offices.filter((office): office is Office => office !== null && isOfficeAccessActive(office));
}

export async function saveLegalOfficeAccess(user: User, officeIds: string[], updatedBy: string) {
  if (!user.officeId || !isEligibleLegalAccount(user)) throw new Error("Selecciona una cuenta de Legal con oficina principal.");
  const ids = [...new Set(officeIds)].filter((id) => id !== user.officeId);
  const offices = await Promise.all(ids.map(getOffice));
  if (offices.some((office) => office === null)) throw new Error("Una de las oficinas seleccionadas ya no existe.");
  await redis.global.set(key(user.username), {
    officeIds: ids,
    accountCreatedAt: user.createdAt,
    homeOfficeId: user.officeId,
    updatedBy,
    updatedAt: new Date().toISOString(),
  } satisfies Grants);
}
