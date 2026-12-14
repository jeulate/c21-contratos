import { NextResponse } from "next/server";
import { readSiteSeoImage } from "@/lib/site-seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const image = await readSiteSeoImage();
    if (!image) return new NextResponse("No hay una imagen SEO configurada.", { status: 404 });
    return new NextResponse(new Uint8Array(image.bytes), {
      headers: {
        "Content-Type": image.mimeType,
        "Cache-Control": "public, max-age=300, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("No se pudo leer la imagen SEO:", error);
    return new NextResponse("No se pudo cargar la imagen SEO.", { status: 500 });
  }
}
