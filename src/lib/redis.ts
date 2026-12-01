import Redis from "ioredis";
import { AsyncLocalStorage } from "node:async_hooks";

const tenantContext = new AsyncLocalStorage<string>();

export function setTenantContext(officeId: string) {
  tenantContext.enterWith(officeId);
}

export function runWithTenantContext<T>(officeId: string, callback: () => T): T {
  return tenantContext.run(officeId, callback);
}

export function getTenantContext() {
  return tenantContext.getStore() ?? null;
}

const client = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", {
  keyPrefix: process.env.REDIS_KEY_PREFIX ?? "c21-contratos:",
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  retryStrategy: (attempt) => Math.min(attempt * 250, 2_000),
});

client.on("error", (error) => console.error("Redis local:", error.message));

async function ensureConnected() {
  if (client.status === "wait") await client.connect();
}

function scopedKey(key: string) {
  const officeId = tenantContext.getStore();
  if (officeId === undefined) throw new Error("Falta el contexto de oficina para acceder a datos de la empresa.");
  return officeId ? `office:${officeId}:${key}` : key;
}

async function get<T>(key: string): Promise<T | null> {
  await ensureConnected();
  return parse<T>(await client.get(scopedKey(key)));
}

async function set(key: string, value: unknown): Promise<void> {
  await ensureConnected();
  await client.set(scopedKey(key), JSON.stringify(value));
}

async function del(key: string): Promise<void> {
  await ensureConnected();
  await client.del(scopedKey(key));
}

async function zrem(key: string, member: string): Promise<void> {
  await ensureConnected();
  await client.zrem(scopedKey(key), member);
}

async function mget<T>(...keys: string[]): Promise<T> {
  if (!keys.length) return [] as T;
  await ensureConnected();
  return (await client.mget(...keys.map(scopedKey))).map((value) => parse(value)) as T;
}

async function smembers(key: string): Promise<string[]> {
  await ensureConnected();
  return client.smembers(scopedKey(key));
}

async function sadd(key: string, member: string): Promise<void> {
  await ensureConnected();
  await client.sadd(scopedKey(key), member);
}

async function zadd(key: string, entry: { score: number; member: string }): Promise<void> {
  await ensureConnected();
  await client.zadd(scopedKey(key), entry.score, entry.member);
}

async function zrange<T extends string[]>(key: string, start: number, stop: number, options?: { rev?: boolean }): Promise<T> {
  await ensureConnected();
  const redisKey = scopedKey(key);
  const values = options?.rev
    ? await client.zrevrange(redisKey, start, stop)
    : await client.zrange(redisKey, start, stop);
  return values as T;
}

const store = { get, set, del, zrem, mget, smembers, sadd, zadd, zrange };

function parse<T>(value: string | null): T | null {
  return value === null ? null : (JSON.parse(value) as T);
}

const globalStore = {
  get: <T>(key: string) => tenantContext.run("", () => get<T>(key)),
  set: (key: string, value: unknown) => tenantContext.run("", () => set(key, value)),
  del: (key: string) => tenantContext.run("", () => del(key)),
  zrem: (key: string, member: string) => tenantContext.run("", () => zrem(key, member)),
  mget: <T>(...keys: string[]) => tenantContext.run("", () => mget<T>(...keys)),
  smembers: (key: string) => tenantContext.run("", () => smembers(key)),
  sadd: (key: string, member: string) => tenantContext.run("", () => sadd(key, member)),
  zadd: (key: string, entry: { score: number; member: string }) => tenantContext.run("", () => zadd(key, entry)),
  zrange: <T extends string[]>(key: string, start: number, stop: number, options?: { rev?: boolean }) => tenantContext.run("", () => zrange<T>(key, start, stop, options)),
};

export const redis = Object.assign(store, { global: globalStore });
