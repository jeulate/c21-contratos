"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import Image from "next/image";
import { MAX_CONTRACT_EVIDENCE_IMAGES, MAX_CONTRACT_EVIDENCE_PDF_BYTES, MAX_CONTRACT_EVIDENCE_SOURCE_BYTES, MIN_CONTRACT_EVIDENCE_IMAGES } from "@/lib/contract-evidence-constants";
import { compressBrowserImageToWebp } from "@/lib/compress-browser-image";

type UploadItem = {
  id: string;
  fileName: string;
  previewUrl?: string;
  isPdf: boolean;
  originalSize: number;
  compressedSize?: number;
  progress: number;
  status: "compressing" | "uploading" | "uploaded" | "error";
  error?: string;
};

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
export function ContractEvidenceUploader({
  sessionId,
  onChange,
  existingCount = 0,
  existingImageCount = 0,
}: {
  sessionId: string;
  onChange: (ids: string[], uploading: boolean, uploadedImageCount: number) => void;
  existingCount?: number;
  existingImageCount?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const requests = useRef(new Map<string, XMLHttpRequest>());
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [selectionError, setSelectionError] = useState("");
  const uploadedIds = useMemo(() => items.filter((item) => item.status === "uploaded").map((item) => item.id), [items]);
  const uploadedImageCount = items.filter((item) => item.status === "uploaded" && !item.isPdf).length;
  const uploading = items.some((item) => item.status === "compressing" || item.status === "uploading");

  useEffect(() => {
    onChange(uploadedIds, uploading, uploadedImageCount);
  }, [items, onChange, uploadedIds, uploadedImageCount, uploading]);

  function updateItem(id: string, update: Partial<UploadItem>) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...update } : item));
  }

  function uploadFile(id: string, file: File) {
    return new Promise<void>((resolve, reject) => {
      const request = new XMLHttpRequest();
      requests.current.set(id, request);
      request.open("POST", "/api/contract-evidence/staging");
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) updateItem(id, { progress: 20 + Math.round((event.loaded / event.total) * 80) });
      };
      request.onload = () => {
        requests.current.delete(id);
        if (request.status >= 200 && request.status < 300) {
          updateItem(id, { status: "uploaded", progress: 100, compressedSize: file.size, fileName: file.name });
          resolve();
          return;
        }
        let message = "No se pudo subir el archivo.";
        try { message = JSON.parse(request.responseText) as string; } catch { if (request.responseText) message = request.responseText; }
        reject(new Error(message));
      };
      request.onerror = () => { requests.current.delete(id); reject(new Error("Error de red durante la carga.")); };
      request.onabort = () => { requests.current.delete(id); reject(new Error("Carga cancelada.")); };
      const data = new FormData();
      data.append("sessionId", sessionId);
      data.append("id", id);
      data.append("file", file, file.name);
      request.send(data);
    });
  }

  async function processItem(item: UploadItem, source: File) {
    try {
      let file = source;
      if (!item.isPdf) {
        file = await compressBrowserImageToWebp(source);
        const previewUrl = URL.createObjectURL(file);
        setItems((current) => current.map((existing) => {
          if (existing.id !== item.id) return existing;
          if (existing.previewUrl) URL.revokeObjectURL(existing.previewUrl);
          return { ...existing, previewUrl, fileName: file.name, compressedSize: file.size, status: "uploading", progress: 20 };
        }));
      } else {
        updateItem(item.id, { status: "uploading", progress: 10 });
      }
      await uploadFile(item.id, file);
    } catch (error) {
      updateItem(item.id, { status: "error", error: error instanceof Error ? error.message : "No se pudo preparar la imagen." });
    }
  }

  function acceptFiles(fileList: FileList | File[]) {
    setSelectionError("");
    const selected = Array.from(fileList);
    const room = MAX_CONTRACT_EVIDENCE_IMAGES - existingCount - items.length;
    if (room <= 0) {
      setSelectionError(`Puedes adjuntar hasta ${MAX_CONTRACT_EVIDENCE_IMAGES} archivos entre imágenes y PDF.`);
      return;
    }
    const additions: { item: UploadItem; file: File }[] = [];
    for (const file of selected) {
      if (additions.length >= room) break;
      if (!allowedTypes.has(file.type)) {
        setSelectionError("Usa imágenes JPG, PNG o WebP o archivos PDF. SVG y HEIC no están admitidos.");
        continue;
      }
      if (file.type === "application/pdf" && file.size > MAX_CONTRACT_EVIDENCE_PDF_BYTES) {
        setSelectionError("Cada PDF debe pesar como máximo 4 MB.");
        continue;
      }
      if (file.size > MAX_CONTRACT_EVIDENCE_SOURCE_BYTES) {
        setSelectionError("Cada imagen original debe pesar como máximo 50 MB. Se reducirá a WebP antes de subirla.");
        continue;
      }
      const id = crypto.randomUUID();
      additions.push({
        file,
        item: {
          id,
          fileName: file.name,
          previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
          isPdf: file.type === "application/pdf",
          originalSize: file.size,
          progress: 5,
          status: "compressing",
        },
      });
    }
    if (selected.length > room) setSelectionError(`Se agregaron hasta ${MAX_CONTRACT_EVIDENCE_IMAGES} archivos.`);
    if (!additions.length) return;
    setItems((current) => [...current, ...additions.map(({ item }) => item)]);
    let nextIndex = 0;
    const workers = Array.from({ length: Math.min(3, additions.length) }, async () => {
      while (nextIndex < additions.length) {
        const currentIndex = nextIndex++;
        const { item, file } = additions[currentIndex];
        await processItem(item, file);
      }
    });
    void Promise.all(workers);
  }

  function handleSelection(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) acceptFiles(event.target.files);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    acceptFiles(event.dataTransfer.files);
  }

  function removeItem(item: UploadItem) {
    requests.current.get(item.id)?.abort();
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    if (item.status === "uploaded" || item.status === "uploading") {
      void fetch(`/api/contract-evidence/staging?sessionId=${encodeURIComponent(sessionId)}&id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    }
  }

  const uploadedCount = uploadedIds.length;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-carbon-800 dark:bg-carbon-900 sm:p-5 lg:col-span-2">
      <input type="hidden" name="evidenceIds" value={JSON.stringify(uploadedIds)} />
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink dark:text-white">Documentación de respaldo</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">
            Adjunta al menos {MIN_CONTRACT_EVIDENCE_IMAGES} imágenes. Se optimizan a un máximo de 1 MB cada una; los PDF pueden pesar hasta 4 MB.
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${existingImageCount + uploadedImageCount >= MIN_CONTRACT_EVIDENCE_IMAGES ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" : "bg-amber-100 text-amber-900 dark:bg-gold-500/15 dark:text-gold-100"}`}>
          {existingImageCount + uploadedImageCount} imágenes · {existingCount + uploadedCount}/{MAX_CONTRACT_EVIDENCE_IMAGES} archivos
        </span>
      </div>

      <div
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${dragging ? "border-gold-600 bg-gold-50 dark:bg-gold-500/10" : "border-stone-300 bg-stone-50/70 dark:border-carbon-700 dark:bg-carbon-950/40"}`}
      >
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-white text-gold-700 shadow-sm dark:bg-carbon-800 dark:text-gold-300">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-5 w-5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0L7 9m5-5 5 5M4 16.5v1A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-1" /></svg>
        </span>
        <p className="mt-3 text-sm font-semibold text-ink dark:text-white">Arrastra y suelta imágenes o PDF aquí</p>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Imágenes JPG, PNG o WebP: máximo 50 MB originales y se optimizan antes de subirlas. PDF: máximo 4 MB cada uno.</p>
        <button type="button" className="btn-ghost mt-4" onClick={() => inputRef.current?.click()} disabled={existingCount + items.length >= MAX_CONTRACT_EVIDENCE_IMAGES}>Seleccionar archivos</button>
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple className="sr-only" onChange={handleSelection} />
      </div>

      {selectionError && <p role="alert" className="mt-3 text-sm text-amber-800 dark:text-gold-200">{selectionError}</p>}

      {items.length > 0 && <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item, index) => (
          <li key={item.id} className="flex min-w-0 gap-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-carbon-800 dark:bg-carbon-950/50">
            {item.previewUrl ? <Image src={item.previewUrl} alt={`Vista previa de ${item.fileName}`} width={96} height={96} unoptimized className="h-16 w-16 shrink-0 rounded-lg bg-stone-100 object-cover dark:bg-carbon-800" /> : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-red-50 text-xs font-bold text-red-700 dark:bg-red-500/10 dark:text-red-200">PDF</span>}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-xs font-medium text-ink dark:text-carbon-100">{index + 1}. {item.fileName}</p>
                <button type="button" onClick={() => removeItem(item)} aria-label={`Quitar ${item.fileName}`} className="text-xs font-semibold text-ink-mute hover:text-red-700 dark:text-carbon-400 dark:hover:text-red-300">Quitar</button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink-mute dark:text-carbon-400">
              <span>{item.status === "compressing" ? "Optimizando imagen…" : item.status === "uploading" ? "Subiendo…" : item.status === "uploaded" ? "Lista" : "No se pudo cargar"}</span>
                <span>{item.compressedSize ? `${(item.compressedSize / 1024).toFixed(0)} KB` : `${(item.originalSize / 1024).toFixed(0)} KB original`}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-200 dark:bg-carbon-800" role="progressbar" aria-label={`Carga de ${item.fileName}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress}>
                <div className={`h-full rounded-full transition-[width] duration-200 ${item.status === "error" ? "bg-red-500" : item.status === "uploaded" ? "bg-emerald-500" : "bg-gold-600"}`} style={{ width: `${item.status === "error" ? 100 : item.progress}%` }} />
              </div>
              {item.error && <p role="alert" className="mt-1 text-[11px] text-red-700 dark:text-red-300">{item.error}</p>}
            </div>
          </li>
        ))}
      </ul>}
    </section>
  );
}
