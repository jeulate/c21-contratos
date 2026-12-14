import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { deleteSiteSeoImage, getSiteSeoImageReference, saveSiteSeoImage, saveSiteSeoSettings } from "@/lib/site-seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const maxImageBytes = 3 * 1024 * 1024;
const supportedImageTypes = new Map<string, "image/jpeg" | "image/png" | "image/webp">([
  ["image/jpeg", "image/jpeg"],
  ["image/png", "image/png"],
  ["image/webp", "image/webp"],
]);

function hasValidImageSignature(bytes: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  return mimeType === "image/webp" && bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (!session.platformAdmin) return NextResponse.json({ error: "Acceso restringido al administrador de la plataforma." }, { status: 403 });

  let uploadedImage: { id: string; mimeType: "image/jpeg" | "image/png" | "image/webp" } | null = null;
  let settingsSaved = false;
  try {
    const formData = await request.formData();
    const title = String(formData.get("title") ?? "");
    const description = String(formData.get("description") ?? "");
    const previousImage = await getSiteSeoImageReference();
    const imageEntry = formData.get("image");
    let imageId = previousImage?.id ?? null;
    let imageMimeType = previousImage?.mimeType ?? null;

    if (imageEntry instanceof File && imageEntry.size > 0) {
      if (imageEntry.size > maxImageBytes) return NextResponse.json({ error: "La imagen debe pesar como máximo 3 MB." }, { status: 400 });
      imageMimeType = supportedImageTypes.get(imageEntry.type) ?? null;
      if (!imageMimeType) return NextResponse.json({ error: "Usa una imagen JPG, PNG o WebP." }, { status: 400 });
      const bytes = Buffer.from(await imageEntry.arrayBuffer());
      if (!hasValidImageSignature(bytes, imageMimeType)) return NextResponse.json({ error: "El archivo no coincide con el formato de imagen declarado." }, { status: 400 });
      imageId = crypto.randomUUID();
      await saveSiteSeoImage(imageId, imageMimeType, bytes);
      uploadedImage = { id: imageId, mimeType: imageMimeType };
    }

    const settings = await saveSiteSeoSettings({ title, description, imageId, imageMimeType });
    settingsSaved = true;
    if (uploadedImage && previousImage && previousImage.id !== uploadedImage.id) {
      await deleteSiteSeoImage(previousImage.id, previousImage.mimeType);
    }
    const { revalidatePath, revalidateTag } = await import("next/cache");
    revalidateTag("site-seo-settings");
    revalidatePath("/", "layout");
    return NextResponse.json({ settings });
  } catch (error) {
    if (uploadedImage && !settingsSaved) await deleteSiteSeoImage(uploadedImage.id, uploadedImage.mimeType);
    console.error("No se pudo guardar la configuración SEO:", error);
    const message = error instanceof Error ? error.message : "No se pudo guardar la configuración SEO.";
    const status = /título|descripción/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
