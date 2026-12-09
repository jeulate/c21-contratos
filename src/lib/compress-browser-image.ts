import { MAX_CONTRACT_EVIDENCE_BYTES } from "@/lib/contract-evidence-constants";

async function decodeSource(source: File) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(source);
      return { image: bitmap as CanvasImageSource, width: bitmap.width, height: bitmap.height, dispose: () => bitmap.close() };
    } catch {
      // Some mobile browsers cannot decode certain PNG files through createImageBitmap.
    }
  }

  const objectUrl = URL.createObjectURL(source);
  const image = new Image();
  image.decoding = "async";
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("El navegador no pudo abrir esta imagen."));
      image.src = objectUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("La imagen no tiene dimensiones válidas.");
    return { image: image as CanvasImageSource, width: image.naturalWidth, height: image.naturalHeight, dispose: () => URL.revokeObjectURL(objectUrl) };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error instanceof Error ? error : new Error("El navegador no pudo abrir esta imagen.");
  }
}

/** Compresses a browser-decodable image to WebP, capped at the evidence storage limit. */
export async function compressBrowserImageToWebp(source: File, onProgress?: (progress: number) => void) {
  onProgress?.(0);
  const decoded = await decodeSource(source);
  onProgress?.(15);
  try {
    let attempts = 0;
    const totalAttempts = 6 * 5;
    for (const maxDimension of [1920, 1600, 1280, 1024, 800, 640]) {
      const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(decoded.width * scale));
      canvas.height = Math.max(1, Math.round(decoded.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("El navegador no pudo preparar la imagen.");
      context.drawImage(decoded.image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (value) => value ? resolve(value) : reject(new Error("No se pudo comprimir la imagen.")),
            "image/webp",
            quality,
          );
        });
        attempts += 1;
        onProgress?.(Math.min(95, 15 + Math.round((attempts / totalAttempts) * 80)));
        if (blob.type === "image/webp" && blob.size <= MAX_CONTRACT_EVIDENCE_BYTES) {
          const baseName = source.name.replace(/\.[^.]+$/, "").slice(0, 100) || "imagen";
          onProgress?.(100);
          return new File([blob], `${baseName}.webp`, { type: "image/webp", lastModified: Date.now() });
        }
      }
    }
    throw new Error("No se pudo reducir la imagen a 1 MB. Prueba con otra imagen.");
  } finally {
    decoded.dispose();
  }
}
