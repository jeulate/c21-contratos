import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { MAX_CONTRACT_EVIDENCE_BYTES, MAX_CONTRACT_EVIDENCE_IMAGES, MAX_CONTRACT_EVIDENCE_PDF_BYTES, MIN_CONTRACT_EVIDENCE_FILES } from "./contract-evidence-constants";
import type { ClosureEvidence } from "./closures";
import { redis } from "./redis";

export { MAX_CONTRACT_EVIDENCE_BYTES, MAX_CONTRACT_EVIDENCE_IMAGES, MAX_CONTRACT_EVIDENCE_PDF_BYTES, MIN_CONTRACT_EVIDENCE_FILES } from "./contract-evidence-constants";

export type ContractEvidence = {
  id: string;
  fileName: string;
  mimeType: "image/webp" | "image/jpeg" | "image/png" | "application/pdf";
  size: number;
  uploadedAt: string;
  uploadedBy?: string;
  uploadedByName?: string;
};

type StagedEvidenceManifest = ContractEvidence;
type StorageMode = "local" | "bunny";
type BunnyDirectoryEntry = { ObjectName?: string; IsDirectory?: boolean; Length?: number; LastChanged?: string };

const evidenceRoot = () => path.resolve(process.env.CONTRACT_EVIDENCE_DIR ?? path.join(process.cwd(), "storage", "contract-evidence"));
const safeSegment = (value: string) => /^[a-zA-Z0-9._-]{1,80}$/.test(value) && !value.includes("..");
const extensionFor = (mimeType: ContractEvidence["mimeType"]) => ({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" })[mimeType];
const supportedMimeTypes: ContractEvidence["mimeType"][] = ["image/webp", "image/jpeg", "image/png", "application/pdf"];
const isImageEvidence = (evidence: ContractEvidence) => evidence.mimeType.startsWith("image/");
const maxBytesFor = (mimeType: ContractEvidence["mimeType"]) => mimeType === "application/pdf" ? MAX_CONTRACT_EVIDENCE_PDF_BYTES : MAX_CONTRACT_EVIDENCE_BYTES;
const MAX_ADVISOR_PHOTO_BYTES = 1024 * 1024;
const defaultOfficeId = "oficina-rita-quiroga";
const closureReceiptSlots = ["payment", "office", "team-leader"] as const;
type ClosureReceiptSlot = (typeof closureReceiptSlots)[number];
const officeStorageUsageTtlMs = 10 * 60 * 1000;

export type OfficeStorageUsage = { bytes: number; calculatedAt: string; source: StorageMode };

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

function storageMode(): StorageMode {
  const configuredMode = process.env.CONTRACT_EVIDENCE_STORAGE;
  if (configuredMode === "local") {
    if (process.env.VERCEL) throw new Error("El almacenamiento local de evidencias no es persistente en Vercel. Configura Bunny Storage.");
    return "local";
  }
  if (configuredMode === "bunny") return "bunny";
  if (configuredMode) throw new Error("CONTRACT_EVIDENCE_STORAGE debe ser 'local' o 'bunny'.");
  // Vercel's filesystem is ephemeral. Prefer a clear configuration error over silently losing evidence.
  return process.env.VERCEL ? "bunny" : "local";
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

function bunnyUrl(key: string, directory = false) {
  const { zone, endpoint } = bunnyConfig();
  const segments = key.split("/").filter(Boolean);
  if (segments.length === 0 || segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error("Ruta de almacenamiento inválida.");
  }
  const encodedKey = segments.map(encodeURIComponent).join("/");
  return `https://${endpoint}/${encodeURIComponent(zone)}/${encodedKey}${directory ? "/" : ""}`;
}

async function bunnyRequest(key: string, method: "GET" | "PUT" | "DELETE", body?: Buffer, directory = false) {
  const { password } = bunnyConfig();
  const requestBody = body ? Uint8Array.from(body) : undefined;
  const response = await fetch(bunnyUrl(key, directory), {
    method,
    headers: {
      AccessKey: password,
      ...(body ? { "Content-Type": "application/octet-stream" } : {}),
    },
    body: requestBody,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 240);
    throw new Error(`Bunny Storage respondió ${response.status}${detail ? `: ${detail}` : ""}.`);
  }
  return response;
}

async function bunnyPut(key: string, bytes: Buffer) {
  await bunnyRequest(key, "PUT", bytes);
}

async function bunnyRead(key: string) {
  const response = await bunnyRequest(key, "GET");
  return Buffer.from(await response.arrayBuffer());
}

async function bunnyDelete(key: string, ignoreMissing = false) {
  try {
    await bunnyRequest(key, "DELETE");
  } catch (error) {
    if (ignoreMissing && error instanceof Error && error.message.includes("respondió 404")) return;
    throw error;
  }
}

async function bunnyList(directoryKey: string): Promise<BunnyDirectoryEntry[]> {
  const response = await bunnyRequest(directoryKey, "GET", undefined, true);
  const entries: unknown = await response.json();
  if (!Array.isArray(entries)) throw new Error("Bunny Storage devolvió una lista de archivos inválida.");
  return entries.filter((entry): entry is BunnyDirectoryEntry => Boolean(entry && typeof entry === "object"));
}

async function bunnyDirectoryBytes(root: string) {
  let directories = [root];
  let totalBytes = 0;
  while (directories.length) {
    const nextDirectories: string[] = [];
    for (let offset = 0; offset < directories.length; offset += 4) {
      const batch = directories.slice(offset, offset + 4);
      const entriesByDirectory = await Promise.all(batch.map(async (directory) => {
        try {
          return await bunnyList(directory);
        } catch (error) {
          if (error instanceof Error && error.message.includes("respondió 404")) return [];
          throw error;
        }
      }));
      for (let index = 0; index < entriesByDirectory.length; index += 1) {
        for (const entry of entriesByDirectory[index]) {
          const name = entry.ObjectName?.replace(/\/+$/, "");
          if (!name || !safeSegment(name)) continue;
          if (entry.IsDirectory) nextDirectories.push(`${batch[index]}/${name}`);
          else if (Number.isFinite(entry.Length) && (entry.Length ?? 0) > 0) totalBytes += entry.Length!;
        }
      }
    }
    directories = nextDirectories;
  }
  return totalBytes;
}

async function localDirectoryBytes(root: string): Promise<number> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return 0;
    throw error;
  }
  const sizes = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(root, entry.name);
    if (entry.isDirectory()) return localDirectoryBytes(entryPath);
    if (entry.isFile()) return (await stat(entryPath)).size;
    return 0;
  }));
  return sizes.reduce((sum, size) => sum + size, 0);
}

/** Reads the last known office storage total without starting a storage scan. */
export async function getCachedOfficeStorageUsage(officeId: string): Promise<OfficeStorageUsage | null> {
  if (!safeSegment(officeId)) throw new Error("Identificador de oficina inválido.");
  const cacheKey = `office-storage-usage:${officeId}`;
  const cached = await redis.global.get<OfficeStorageUsage>(cacheKey);
  return cached && Number.isFinite(cached.bytes) && cached.bytes >= 0 ? cached : null;
}

/** Returns a short-lived cached total for the files stored under one office's storage folders. */
export async function getOfficeStorageUsage(officeId: string): Promise<OfficeStorageUsage> {
  if (!safeSegment(officeId)) throw new Error("Identificador de oficina inválido.");
  const cached = await getCachedOfficeStorageUsage(officeId);
  const cachedAt = cached ? Date.parse(cached.calculatedAt) : Number.NaN;
  if (cached && Number.isFinite(cachedAt) && Date.now() - cachedAt < officeStorageUsageTtlMs) return cached;

  const mode = storageMode();
  const roots = [`offices/${officeId}`, `cierres/${officeId}`];
  if (officeId === defaultOfficeId) roots.push("contracts", "advisors");
  let totalBytes = 0;
  for (const root of roots) {
    totalBytes += mode === "bunny"
      ? await bunnyDirectoryBytes(root)
      : await localDirectoryBytes(path.join(evidenceRoot(), ...root.split("/")));
  }
  const result: OfficeStorageUsage = {
    bytes: totalBytes,
    calculatedAt: new Date().toISOString(),
    source: mode,
  };
  await redis.global.set(`office-storage-usage:${officeId}`, result);
  return result;
}

export function isEvidenceIdentifier(value: string) {
  return /^[a-f0-9-]{36}$/i.test(value);
}

function closureReceiptPath(officeId: string, username: string, closureId: string, slot: ClosureReceiptSlot, mimeType: string, revision?: string) {
  const advisor = username.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!safeSegment(officeId) || !safeSegment(advisor) || !isEvidenceIdentifier(closureId) || !closureReceiptSlots.includes(slot) || (revision && !isEvidenceIdentifier(revision))) throw new Error("Identificador de comprobante inválido.");
  const extension = mimeType === "image/webp" ? "webp" : mimeType === "image/png" ? "png" : mimeType === "image/jpeg" ? "jpg" : "";
  if (!extension) throw new Error("El formato del comprobante no es válido.");
  return { key: `cierres/${officeId}/${advisor}/${closureId}/${slot}${revision ? `-${revision}` : ""}.${extension}`, advisor, extension };
}

function closureReceiptEvidencePath(officeId: string, username: string, closureId: string, slot: ClosureReceiptSlot, evidence: ClosureEvidence) {
  const { key: canonical, extension } = closureReceiptPath(officeId, username, closureId, slot, evidence.mimeType);
  if (evidence.storageKey === canonical) return canonical;
  const directory = canonical.slice(0, canonical.lastIndexOf("/") + 1);
  const filename = evidence.storageKey.startsWith(directory) ? evidence.storageKey.slice(directory.length) : "";
  if (!new RegExp(`^${slot}-[a-f0-9-]{36}\\.${extension}$`, "i").test(filename)) throw new Error("La ruta del comprobante no coincide con el cierre.");
  return evidence.storageKey;
}

export async function saveClosureReceipt(officeId: string, username: string, closureId: string, slot: ClosureReceiptSlot, fileName: string, mimeType: string, bytes: Buffer, revision?: string): Promise<ClosureEvidence> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_CONTRACT_EVIDENCE_BYTES) throw new Error("El comprobante debe pesar como máximo 1 MB.");
  const { key } = closureReceiptPath(officeId, username, closureId, slot, mimeType, revision);
  if (storageMode() === "bunny") await bunnyPut(key, bytes);
  else {
    const localPath = path.join(evidenceRoot(), ...key.split("/"));
    await mkdir(path.dirname(localPath), { recursive: true, mode: 0o700 });
    await writeFile(localPath, bytes, { flag: "wx", mode: 0o600 });
  }
  return {
    storageKey: key,
    fileName: path.basename(fileName).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 140) || "comprobante.webp",
    mimeType,
    size: bytes.byteLength,
    uploadedAt: new Date().toISOString(),
    uploadedBy: username,
  };
}

export async function deleteClosureReceipt(officeId: string, username: string, closureId: string, slot: ClosureReceiptSlot, evidence: ClosureEvidence) {
  const key = closureReceiptEvidencePath(officeId, username, closureId, slot, evidence);
  if (storageMode() === "bunny") await bunnyDelete(key, true);
  else await rm(path.join(evidenceRoot(), ...key.split("/")), { force: true });
}

export async function readClosureReceipt(officeId: string, username: string, closureId: string, slot: ClosureReceiptSlot, evidence: ClosureEvidence) {
  const key = closureReceiptEvidencePath(officeId, username, closureId, slot, evidence);
  if (storageMode() === "bunny") return bunnyRead(key);
  return readFile(path.join(evidenceRoot(), ...key.split("/")));
}

function userStagingDirectory(officeId: string, username: string, sessionId: string) {
  if (!safeSegment(officeId) || !safeSegment(username) || !isEvidenceIdentifier(sessionId)) throw new Error("Identificador de carga inválido.");
  return path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "staging", sessionId);
}

function userStagingKey(officeId: string, username: string, sessionId: string) {
  if (!safeSegment(officeId) || !safeSegment(username) || !isEvidenceIdentifier(sessionId)) throw new Error("Identificador de carga inválido.");
  return `offices/${officeId}/advisors/${username.toLowerCase()}/staging/${sessionId}`;
}

function contractKey(officeId: string, username: string, contractId: string) {
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId)) throw new Error("Identificador de contrato inválido.");
  return `offices/${officeId}/advisors/${username.toLowerCase()}/contracts/${contractId}`;
}

export async function createOfficeStorageFolder(office: { id: string; name: string; storagePrefix: string }) {
  if (!safeSegment(office.id) || office.storagePrefix !== `offices/${office.id}`) throw new Error("La carpeta asignada a la oficina no es válida.");
  const marker = Buffer.from(JSON.stringify({ officeId: office.id, name: office.name }));
  if (storageMode() === "bunny") {
    await bunnyPut(`${office.storagePrefix}/.office.json`, marker);
    return;
  }
  await mkdir(path.join(evidenceRoot(), "offices", office.id), { recursive: true, mode: 0o700 });
  await writeFile(path.join(evidenceRoot(), "offices", office.id, ".office.json"), marker, { mode: 0o600 });
}

function manifestFromJSON(contents: string, id: string): StagedEvidenceManifest {
  let manifest: StagedEvidenceManifest;
  try {
    manifest = JSON.parse(contents) as StagedEvidenceManifest;
  } catch {
    throw new Error("Los datos temporales de una imagen no son válidos.");
  }
  if (!manifest || manifest.id !== id || !supportedMimeTypes.includes(manifest.mimeType) || !Number.isInteger(manifest.size) || manifest.size <= 0 || manifest.size > maxBytesFor(manifest.mimeType) || typeof manifest.fileName !== "string" || typeof manifest.uploadedAt !== "string") {
    throw new Error("Uno de los archivos no es válido o supera el tamaño permitido.");
  }
  return manifest;
}

export async function saveStagedContractEvidence(
  officeId: string,
  username: string,
  sessionId: string,
  id: string,
  fileName: string,
  mimeType: ContractEvidence["mimeType"],
  bytes: Buffer,
) {
  if (!isEvidenceIdentifier(id)) throw new Error("Identificador de archivo inválido.");
  if (!supportedMimeTypes.includes(mimeType)) throw new Error("El formato de archivo no es válido.");
  if (bytes.byteLength === 0 || bytes.byteLength > maxBytesFor(mimeType)) throw new Error(mimeType === "application/pdf" ? "El PDF debe pesar como máximo 4 MB." : "La imagen comprimida debe pesar como máximo 1 MB.");

  await cleanupExpiredStaging(officeId, username);
  const manifest: StagedEvidenceManifest = {
    id,
    fileName: path.basename(fileName).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 140) || `respaldo.${extensionFor(mimeType)}`,
    mimeType,
    size: bytes.byteLength,
    uploadedAt: new Date().toISOString(),
  };
  const extension = extensionFor(mimeType);

  if (storageMode() === "bunny") {
    const base = `${userStagingKey(officeId, username, sessionId)}/${id}`;
    await bunnyPut(`${base}.${extension}`, bytes);
    try {
      await bunnyPut(`${base}.json`, Buffer.from(JSON.stringify(manifest)));
    } catch (error) {
      await bunnyDelete(`${base}.${extension}`, true);
      throw error;
    }
    return manifest;
  }

  const directory = userStagingDirectory(officeId, username, sessionId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const base = path.join(directory, id);
  await writeFile(`${base}.${extension}`, bytes, { flag: "wx", mode: 0o600 });
  try {
    await writeFile(`${base}.json`, JSON.stringify(manifest), { flag: "wx", mode: 0o600 });
  } catch (error) {
    await rm(`${base}.${extension}`, { force: true });
    throw error;
  }
  return manifest;
}

export async function deleteStagedContractEvidence(officeId: string, username: string, sessionId: string, id: string) {
  if (!isEvidenceIdentifier(id)) return;
  if (storageMode() === "bunny") {
    const base = `${userStagingKey(officeId, username, sessionId)}/${id}`;
    await Promise.all(["webp", "jpg", "png", "pdf", "json"].map((extension) => bunnyDelete(`${base}.${extension}`, true)));
    return;
  }
  const directory = userStagingDirectory(officeId, username, sessionId);
  await Promise.all(["webp", "jpg", "png", "pdf", "json"].map((extension) => rm(path.join(directory, `${id}.${extension}`), { force: true })));
}

export async function finalizeStagedContractEvidence(
  officeId: string,
  username: string,
  sessionId: string,
  contractId: string,
  evidenceIds: string[],
  options?: { minFiles?: number; minImages?: number; maxImages?: number; signed?: boolean },
): Promise<ContractEvidence[]> {
  const minFiles = options?.minFiles ?? MIN_CONTRACT_EVIDENCE_FILES;
  const minImages = options?.minImages ?? 0;
  const maxImages = options?.maxImages ?? MAX_CONTRACT_EVIDENCE_IMAGES;
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId) || evidenceIds.length < minFiles || evidenceIds.length > maxImages) {
    throw new Error(`Adjunta entre ${minFiles} y ${maxImages} documentos de respaldo.`);
  }
  if (new Set(evidenceIds).size !== evidenceIds.length || evidenceIds.some((id) => !isEvidenceIdentifier(id))) {
    throw new Error("La lista de imágenes contiene identificadores inválidos.");
  }

  const mode = storageMode();
  const staged = userStagingKey(officeId, username, sessionId);
  const final = contractKey(officeId, username, contractId);
  const manifests = await Promise.all(evidenceIds.map(async (id) => {
    let manifestContents: string;
    if (mode === "bunny") {
      try {
        manifestContents = (await bunnyRead(`${staged}/${id}.json`)).toString("utf8");
      } catch {
        throw new Error("No se encontró una de las imágenes temporales. Vuelve a cargarla antes de crear el contrato.");
      }
      const manifest = manifestFromJSON(manifestContents, id);
      const extension = extensionFor(manifest.mimeType);
      let bytes: Buffer;
      try {
        bytes = await bunnyRead(`${staged}/${id}.${extension}`);
      } catch {
        throw new Error("No se encontró una de las imágenes cargadas.");
      }
      if (bytes.byteLength !== manifest.size) throw new Error("Una de las imágenes no coincide con los datos cargados.");
      return { manifest, extension, bytes };
    }

    const directory = userStagingDirectory(officeId, username, sessionId);
    try {
      manifestContents = await readFile(path.join(directory, `${id}.json`), "utf8");
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
        throw new Error("No se encontró una de las imágenes temporales. Vuelve a cargarla antes de crear el contrato.");
      }
      throw error;
    }
    const manifest = manifestFromJSON(manifestContents, id);
    const extension = extensionFor(manifest.mimeType);
    const sourcePath = path.join(directory, `${id}.${extension}`);
    const sourceStat = await stat(sourcePath);
    if (!sourceStat.isFile() || sourceStat.size !== manifest.size) throw new Error("No se encontró una de las imágenes cargadas.");
    return { manifest, extension, sourcePath };
  }));

  const imageCount = manifests.filter(({ manifest }) => isImageEvidence(manifest)).length;
  if (imageCount < minImages) throw new Error(`Adjunta al menos ${minImages} imágenes de respaldo.`);
  if (options?.signed && manifests.some(({ manifest }) => !isImageEvidence(manifest) || manifest.size > MAX_CONTRACT_EVIDENCE_BYTES)) {
    throw new Error("Las evidencias firmadas deben ser imágenes de hasta 1 MB.");
  }

  if (mode === "bunny") {
    const uploaded: string[] = [];
    try {
      for (const { manifest, extension, bytes } of manifests) {
        const key = `${final}/${manifest.id}${options?.signed ? "-signed" : ""}.${extension}`;
        await bunnyPut(key, bytes!);
        uploaded.push(key);
      }
    } catch (error) {
      await Promise.all(uploaded.map((key) => bunnyDelete(key, true)));
      throw error;
    }
    try {
      await bunnyDelete(staged, true);
    } catch {
      // A failed cleanup leaves only temporary objects; it must not invalidate a saved contract.
    }
    return manifests.map(({ manifest }) => manifest);
  }

  const finalDirectory = path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId);
  await mkdir(finalDirectory, { recursive: true, mode: 0o700 });
  const destinations = manifests.map(({ manifest, extension }) => path.join(finalDirectory, `${manifest.id}${options?.signed ? "-signed" : ""}.${extension}`));
  try {
    await Promise.all(manifests.map(({ sourcePath }, index) => copyFile(sourcePath!, destinations[index])));
    await rm(userStagingDirectory(officeId, username, sessionId), { recursive: true, force: true });
  } catch (error) {
    await Promise.all(destinations.map((filePath) => rm(filePath, { force: true })));
    throw error;
  }
  return manifests.map(({ manifest }) => manifest);
}

export async function removeContractEvidenceFiles(officeId: string, username: string, contractId: string) {
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId)) return;
  if (storageMode() === "bunny") {
    await bunnyDelete(contractKey(officeId, username, contractId), true);
    return;
  }
  await rm(path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId), { recursive: true, force: true });
}

export async function deleteContractEvidenceFile(officeId: string, username: string, contractId: string, evidence: ContractEvidence) {
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId) || !isEvidenceIdentifier(evidence.id) || !supportedMimeTypes.includes(evidence.mimeType)) return;
  const fileName = `${evidence.id}.${extensionFor(evidence.mimeType)}`;
  const key = `${contractKey(officeId, username, contractId)}/${fileName}`;
  if (storageMode() === "bunny") {
    await bunnyDelete(key, true);
    if (officeId === defaultOfficeId) await bunnyDelete(`contracts/${contractId}/${fileName}`, true);
    return;
  }
  await rm(path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId, fileName), { force: true });
  if (officeId === defaultOfficeId) await rm(path.join(evidenceRoot(), "contracts", contractId, fileName), { force: true });
}

export async function saveSignedContractEvidenceFile(officeId: string, username: string, contractId: string, evidence: ContractEvidence, bytes: Buffer) {
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId) || !isEvidenceIdentifier(evidence.id) || !supportedMimeTypes.includes(evidence.mimeType) || !isImageEvidence(evidence)) throw new Error("Identificador de imagen inválido.");
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_CONTRACT_EVIDENCE_BYTES || bytes.byteLength !== evidence.size) throw new Error("La imagen supera el tamaño permitido o no coincide con los datos declarados.");
  const key = `${contractKey(officeId, username, contractId)}/${evidence.id}-signed.${extensionFor(evidence.mimeType)}`;
  if (storageMode() === "bunny") {
    await bunnyPut(key, bytes);
    return;
  }
  const directory = path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await writeFile(path.join(directory, `${evidence.id}-signed.${extensionFor(evidence.mimeType)}`), bytes, { flag: "wx", mode: 0o600 });
}

export async function deleteSignedContractEvidenceFile(officeId: string, username: string, contractId: string, evidence: ContractEvidence) {
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId) || !isEvidenceIdentifier(evidence.id) || !supportedMimeTypes.includes(evidence.mimeType) || !isImageEvidence(evidence)) return;
  const key = `${contractKey(officeId, username, contractId)}/${evidence.id}-signed.${extensionFor(evidence.mimeType)}`;
  if (storageMode() === "bunny") {
    await bunnyDelete(key, true);
    if (officeId === defaultOfficeId) await bunnyDelete(`contracts/${contractId}/${evidence.id}-signed.${extensionFor(evidence.mimeType)}`, true);
    return;
  }
  await rm(path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId, `${evidence.id}-signed.${extensionFor(evidence.mimeType)}`), { force: true });
  if (officeId === defaultOfficeId) await rm(path.join(evidenceRoot(), "contracts", contractId, `${evidence.id}-signed.${extensionFor(evidence.mimeType)}`), { force: true });
}

export async function readContractEvidenceFile(officeId: string, username: string, contractId: string, evidence: ContractEvidence, signed = false) {
  if (!safeSegment(officeId) || !safeSegment(username) || !safeSegment(contractId) || !isEvidenceIdentifier(evidence.id) || !supportedMimeTypes.includes(evidence.mimeType)) throw new Error("Identificador de archivo inválido.");
  const fileName = `${evidence.id}${signed ? "-signed" : ""}.${extensionFor(evidence.mimeType)}`;
  const key = `${contractKey(officeId, username, contractId)}/${fileName}`;
  if (storageMode() === "bunny") {
    try {
      return await bunnyRead(key);
    } catch (error) {
      if (officeId !== defaultOfficeId) throw error;
      const legacyBytes = await bunnyRead(`contracts/${contractId}/${fileName}`);
      await bunnyPut(key, legacyBytes).catch(() => undefined);
      return legacyBytes;
    }
  }
  try {
    return await readFile(path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId, fileName));
  } catch (error) {
    if (officeId !== defaultOfficeId) throw error;
    const legacyBytes = await readFile(path.join(evidenceRoot(), "contracts", contractId, fileName));
    const migratedPath = path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "contracts", contractId, fileName);
    await mkdir(path.dirname(migratedPath), { recursive: true, mode: 0o700 });
    await writeFile(migratedPath, legacyBytes, { flag: "wx", mode: 0o600 }).catch(() => undefined);
    return legacyBytes;
  }
}

function advisorPhotoKey(officeId: string, username: string, id: string, mimeType: ContractEvidence["mimeType"]) {
  if (!safeSegment(officeId) || !safeSegment(username) || !isEvidenceIdentifier(id) || !supportedMimeTypes.includes(mimeType)) {
    throw new Error("Identificador de foto de perfil inválido.");
  }
  return `offices/${officeId}/advisors/${username.toLowerCase()}/profile/${id}.${extensionFor(mimeType)}`;
}

export async function saveAdvisorProfilePhoto(officeId: string, username: string, id: string, mimeType: ContractEvidence["mimeType"], bytes: Buffer) {
  if (!supportedMimeTypes.includes(mimeType) || bytes.byteLength === 0 || bytes.byteLength > MAX_ADVISOR_PHOTO_BYTES) {
    throw new Error("La foto debe ser JPG, PNG o WebP y pesar como máximo 1 MB.");
  }
  const key = advisorPhotoKey(officeId, username, id, mimeType);
  if (storageMode() === "bunny") {
    await bunnyPut(key, bytes);
    return;
  }
  const filePath = path.join(evidenceRoot(), ...key.split("/"));
  await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  await writeFile(filePath, bytes, { flag: "wx", mode: 0o600 });
}

export async function readAdvisorProfilePhoto(officeId: string, username: string, id: string, mimeType: ContractEvidence["mimeType"]) {
  const key = advisorPhotoKey(officeId, username, id, mimeType);
  if (storageMode() === "bunny") {
    try { return await bunnyRead(key); }
    catch (error) {
      if (officeId !== defaultOfficeId) throw error;
      const legacyBytes = await bunnyRead(`advisors/${username.toLowerCase()}/${id}.${extensionFor(mimeType)}`);
      await bunnyPut(key, legacyBytes).catch(() => undefined);
      return legacyBytes;
    }
  }
  try { return await readFile(path.join(evidenceRoot(), ...key.split("/"))); }
  catch (error) {
    if (officeId !== defaultOfficeId) throw error;
    const legacyBytes = await readFile(path.join(evidenceRoot(), "advisors", username.toLowerCase(), `${id}.${extensionFor(mimeType)}`));
    const migratedPath = path.join(evidenceRoot(), ...key.split("/"));
    await mkdir(path.dirname(migratedPath), { recursive: true, mode: 0o700 });
    await writeFile(migratedPath, legacyBytes, { flag: "wx", mode: 0o600 }).catch(() => undefined);
    return legacyBytes;
  }
}

async function cleanupExpiredStaging(officeId: string, username: string) {
  if (!safeSegment(officeId) || !safeSegment(username)) return;
  const expireBefore = Date.now() - 24 * 60 * 60 * 1000;
  if (storageMode() === "bunny") {
    try {
      const stagingKey = `offices/${officeId}/advisors/${username.toLowerCase()}/staging`;
      const sessions = await bunnyList(stagingKey);
      await Promise.all(sessions.filter((entry) => entry.IsDirectory && entry.ObjectName && isEvidenceIdentifier(entry.ObjectName) && entry.LastChanged && new Date(entry.LastChanged).getTime() < expireBefore).map((entry) =>
        bunnyDelete(`${stagingKey}/${entry.ObjectName}`, true).catch(() => undefined)));
    } catch {
      // Cleanup is opportunistic and should never block a valid image upload.
    }
    return;
  }

  const userDirectory = path.join(evidenceRoot(), "offices", officeId, "advisors", username.toLowerCase(), "staging");
  let sessions: string[];
  try {
    sessions = await readdir(userDirectory);
  } catch {
    return;
  }
  await Promise.all(sessions.filter(isEvidenceIdentifier).map(async (sessionId) => {
    const directory = path.join(userDirectory, sessionId);
    try {
      if ((await stat(directory)).mtimeMs < expireBefore) await rm(directory, { recursive: true, force: true });
    } catch {
      // La limpieza es oportunista; no debe impedir una carga válida.
    }
  }));
}
