import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { redis } from "./redis";

export type SiteSeoSettings = {
  title: string;
  description: string;
  imageUrl: string | null;
  updatedAt: string | null;
};

type PersistedSeoSettings = {
  title?: string;
  description?: string;
  imageId?: string | null;
  imageMimeType?: "image/jpeg" | "image/png" | "image/webp" | null;
  updatedAt?: string;
};

export const DEFAULT_SITE_SEO_SETTINGS: SiteSeoSettings = {
  title: "Bumlex | Gestión corporativa",
  description: "Administra contratos, acompaña cada etapa y mantén la información del equipo organizada desde un solo panel.",
  imageUrl: null,
  updatedAt: null,
};

const settingsKey = "site:seo-settings";
const imageRoot = () => path.resolve(process.env.CONTRACT_EVIDENCE_DIR ?? path.join(process.cwd(), "storage", "contract-evidence"), "site-seo");
const imageTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
type SiteSeoImageType = keyof typeof imageTypes;

const bunnyRegions: Record<string, string> = {
  de: "storage.bunnycdn.com",
  uk: "uk.storage.bunnycdn.com",
  ny: "ny.storage.bunnycdn.com",
  la: "la.storage.bunnycdn.com",
  sg: "sg.storage.bunnycdn.com",
  se: "se.storage.bunnycdn.com",
  br: "br.storage.bunnycdn.com",
  jh: "jh.storage.bunnycdn.com",
  syd: "syd.storage.bunnycdn.com",
};

function storageMode(): "local" | "bunny" {
  const mode = process.env.CONTRACT_EVIDENCE_STORAGE;
  if (mode === "local") {
    if (process.env.VERCEL) throw new Error("El almacenamiento local no es persistente en Vercel. Configura Bunny Storage.");
    return "local";
  }
  if (mode === "bunny" || (!mode && process.env.VERCEL)) return "bunny";
  if (!mode) return "local";
  throw new Error("CONTRACT_EVIDENCE_STORAGE debe ser 'local' o 'bunny'.");
}

function imagePath(id: string, mimeType: SiteSeoImageType) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error("Identificador de imagen SEO inválido.");
  return `site/seo/${id}.${imageTypes[mimeType]}`;
}

function bunnyConfig() {
  const zone = process.env.BUNNY_STORAGE_ZONE?.trim();
  const password = process.env.BUNNY_STORAGE_PASSWORD?.trim();
  const region = (process.env.BUNNY_STORAGE_REGION ?? "de").trim().toLowerCase();
  const endpoint = bunnyRegions[region];
  if (!zone || !/^[a-z0-9-]{2,64}$/i.test(zone) || !password || !endpoint) {
    throw new Error("Bunny Storage no está configurado. Revisa BUNNY_STORAGE_ZONE, BUNNY_STORAGE_PASSWORD y BUNNY_STORAGE_REGION.");
  }
  return { zone, password, endpoint };
}

function bunnyUrl(key: string) {
  const { zone, endpoint } = bunnyConfig();
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return `https://${endpoint}/${encodeURIComponent(zone)}/${encodedKey}`;
}

async function bunnyRequest(key: string, method: "GET" | "PUT" | "DELETE", bytes?: Buffer, mimeType?: string) {
  const { password } = bunnyConfig();
  const response = await fetch(bunnyUrl(key), {
    method,
    headers: {
      AccessKey: password,
      ...(bytes && mimeType ? { "Content-Type": mimeType } : {}),
    },
    body: bytes ? Uint8Array.from(bytes) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    if (method === "DELETE" && response.status === 404) return;
    throw new Error(`Bunny Storage respondió ${response.status} al acceder a la imagen SEO.`);
  }
  return response;
}

export const getSiteSeoSettings = unstable_cache(async (): Promise<SiteSeoSettings> => {
  const stored = await redis.global.get<PersistedSeoSettings>(settingsKey);
  const imageId = stored?.imageId;
  const imageMimeType = stored?.imageMimeType;
  const updatedAt = typeof stored?.updatedAt === "string" ? stored.updatedAt : null;
  const imageUrl = typeof imageId === "string" && imageMimeType && imageTypes[imageMimeType]
    ? `/api/site-seo/image?v=${encodeURIComponent(updatedAt ?? imageId)}`
    : null;
  return {
    title: typeof stored?.title === "string" && stored.title.trim() ? stored.title : DEFAULT_SITE_SEO_SETTINGS.title,
    description: typeof stored?.description === "string" && stored.description.trim() ? stored.description : DEFAULT_SITE_SEO_SETTINGS.description,
    imageUrl,
    updatedAt,
  };
}, ["site-seo-settings"], { revalidate: 300, tags: ["site-seo-settings"] });

export async function getSiteSeoImageReference(): Promise<{ id: string; mimeType: SiteSeoImageType } | null> {
  const stored = await redis.global.get<PersistedSeoSettings>(settingsKey);
  if (!stored?.imageId || !stored.imageMimeType || !(stored.imageMimeType in imageTypes)) return null;
  return { id: stored.imageId, mimeType: stored.imageMimeType };
}

export async function saveSiteSeoSettings(input: {
  title: string;
  description: string;
  imageId: string | null;
  imageMimeType: SiteSeoImageType | null;
}): Promise<SiteSeoSettings> {
  const title = input.title.trim();
  const description = input.description.trim();
  if (title.length < 5 || title.length > 70) throw new Error("El título debe tener entre 5 y 70 caracteres.");
  if (description.length < 20 || description.length > 160) throw new Error("La descripción debe tener entre 20 y 160 caracteres.");
  if ((input.imageId === null) !== (input.imageMimeType === null)) throw new Error("La imagen SEO no es válida.");
  if (input.imageId) imagePath(input.imageId, input.imageMimeType!);

  const updatedAt = new Date().toISOString();
  await redis.global.set(settingsKey, {
    title,
    description,
    imageId: input.imageId,
    imageMimeType: input.imageMimeType,
    updatedAt,
  } satisfies PersistedSeoSettings);
  return {
    title,
    description,
    imageUrl: input.imageId ? `/api/site-seo/image?v=${encodeURIComponent(updatedAt)}` : null,
    updatedAt,
  };
}

export async function saveSiteSeoImage(id: string, mimeType: SiteSeoImageType, bytes: Buffer) {
  const key = imagePath(id, mimeType);
  if (storageMode() === "bunny") {
    await bunnyRequest(key, "PUT", bytes, mimeType);
    return;
  }
  const directory = imageRoot();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(path.join(directory, `${id}.${imageTypes[mimeType]}`), bytes, { flag: "wx", mode: 0o600 });
}

export async function readSiteSeoImage(): Promise<{ bytes: Buffer; mimeType: SiteSeoImageType } | null> {
  const stored = await redis.global.get<PersistedSeoSettings>(settingsKey);
  if (!stored?.imageId || !stored.imageMimeType || !(stored.imageMimeType in imageTypes)) return null;
  const mimeType = stored.imageMimeType;
  const key = imagePath(stored.imageId, mimeType);
  if (storageMode() === "bunny") {
    const response = await bunnyRequest(key, "GET");
    return response ? { bytes: Buffer.from(await response.arrayBuffer()), mimeType } : null;
  }
  try {
    const bytes = await readFile(path.join(imageRoot(), `${stored.imageId}.${imageTypes[mimeType]}`));
    return { bytes, mimeType };
  } catch {
    return null;
  }
}

export async function deleteSiteSeoImage(id: string, mimeType: SiteSeoImageType) {
  const key = imagePath(id, mimeType);
  if (storageMode() === "bunny") {
    await bunnyRequest(key, "DELETE").catch(() => undefined);
    return;
  }
  await rm(path.join(imageRoot(), `${id}.${imageTypes[mimeType]}`), { force: true }).catch(() => undefined);
}
