import bcrypt from "bcryptjs";
import { getTenantContext, redis } from "./redis";
import type { Role } from "./session";

export type User = {
  username: string;
  name: string;
  role: Role;
  active: boolean;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
  previousLoginAt?: string;
  loginCount?: number;
  officeId?: string;
  platformAdmin?: boolean;
  advisorProfile?: AdvisorProfile;
  closureCategoryId?: string;
  closureTeamId?: string;
  closureTriple21GroupId?: string;
  activeBeforeOfficeSuspension?: boolean;
};

export type AdvisorProfile = {
  fullName: string;
  identityDocumentType?: "CI" | "CI extranjero";
  identityNumber: string;
  identityIssuedIn: string;
  address: string;
  mobile: string;
  whatsapp: string;
  email: string;
  photoId?: string;
  photoMimeType?: "image/webp" | "image/jpeg" | "image/png";
  updatedAt: string;
};

const key = (u: string) => `user:${u.toLowerCase()}`;

export const getUser = (username: string) => redis.global.get<User>(key(username));

export async function recordUserLogin(username: string) {
  const user = await getUser(username);
  if (!user) throw new Error("Usuario no encontrado");
  const lastLoginAt = new Date().toISOString();
  const updated: User = {
    ...user,
    previousLoginAt: user.lastLoginAt,
    lastLoginAt,
    loginCount: (user.loginCount ?? 0) + 1,
  };
  await redis.global.set(key(username), updated);
  return updated;
}

export async function listUsers(): Promise<User[]> {
  const officeId = getTenantContext();
  if (!officeId) throw new Error("No hay una oficina activa para consultar usuarios.");
  const names = await redis.global.smembers("users:all");
  if (!names.length) return [];
  const users = await redis.global.mget<(User | null)[]>(...names.map(key));
  return users.filter((u): u is User => Boolean(u && u.officeId === officeId)).sort((a, b) => a.name.localeCompare(b.name));
}

export async function listAllUsers(): Promise<User[]> {
  const usernames = await redis.global.smembers("users:all");
  if (!usernames.length) return [];
  const users = await redis.global.mget<(User | null)[]>(...usernames.map(key));
  return users.filter((user): user is User => Boolean(user)).sort((a, b) => a.name.localeCompare(b.name));
}

export async function createUser(input: { username: string; name: string; role: Role; password: string; officeId: string }) {
  const username = input.username.toLowerCase();
  if (await getUser(username)) throw new Error("Ese usuario ya existe");
  const user: User = {
    username,
    name: input.name,
    role: input.role,
    active: true,
    passwordHash: await bcrypt.hash(input.password, 10),
    createdAt: new Date().toISOString(),
    officeId: input.officeId,
  };
  await redis.global.set(key(username), user);
  await redis.global.sadd("users:all", username);
}

export async function patchUser(
  username: string,
  patch: Partial<Pick<User, "active" | "role" | "advisorProfile" | "name" | "officeId" | "activeBeforeOfficeSuspension" | "closureCategoryId" | "closureTeamId" | "closureTriple21GroupId">> & { password?: string },
  options: { allowCrossOffice?: boolean } = {},
) {
  const u = await getUser(username);
  if (!u) throw new Error("Usuario no encontrado");
  const officeId = getTenantContext();
  if (!options.allowCrossOffice && (!officeId || u.officeId !== officeId)) throw new Error("No tienes permiso para modificar este usuario.");
  const { password, ...rest } = patch;
  await redis.global.set(key(username), {
    ...u,
    ...rest,
    ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
  });
}

export async function setOfficeUsersAccess(officeId: string, enabled: boolean, platformAdminUsername?: string) {
  const usernames = await redis.global.smembers("users:all");
  if (!usernames.length) return;
  const users = await redis.global.mget<(User | null)[]>(...usernames.map(key));
  await Promise.all(users.map(async (user) => {
    if (!user || user.officeId !== officeId || user.platformAdmin || user.username.toLowerCase() === platformAdminUsername?.toLowerCase()) return;
    if (!enabled) {
      if (!user.active && typeof user.activeBeforeOfficeSuspension === "boolean") return;
      const previousActive = typeof user.activeBeforeOfficeSuspension === "boolean"
        ? user.activeBeforeOfficeSuspension
        : user.active;
      await redis.global.set(key(user.username), {
        ...user,
        active: false,
        activeBeforeOfficeSuspension: previousActive,
      });
      return;
    }
    if (typeof user.activeBeforeOfficeSuspension === "boolean") {
      const { activeBeforeOfficeSuspension, ...rest } = user;
      await redis.global.set(key(user.username), {
        ...rest,
        active: activeBeforeOfficeSuspension,
      });
    }
  }));
}

export const checkPassword = (u: User, password: string) => bcrypt.compare(password, u.passwordHash);
