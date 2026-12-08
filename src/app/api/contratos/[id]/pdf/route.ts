import { NextResponse } from "next/server";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { getSession, isStaff, withSessionTenant } from "@/lib/auth";
import { getContract } from "@/lib/contracts";
import { getTemplateVersion } from "@/lib/contract-templates";
import { buildContractHtmlDocument } from "@/lib/contract-html-export";
import { preparePdfContractAlignment } from "@/lib/contract-pdf-alignment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PDF_BYTES = 1_000_000;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("No autorizado", { status: 401 });

  return withSessionTenant(session, async () => {
    const { id } = await params;
    const contract = await getContract(id);
    if (!contract || (!isStaff(session) && contract.asesor !== session.username)) {
      return new NextResponse("Contrato no encontrado", { status: 404 });
    }
    if (!contract.templateVersionId) {
      return new NextResponse("Este contrato no tiene una plantilla asignada.", { status: 409 });
    }

    const template = await getTemplateVersion(contract.templateVersionId);
    if (!template) return new NextResponse("No se encontró la versión de plantilla del contrato.", { status: 410 });
    if (template.format !== "html" && !template.htmlContent) {
      return new NextResponse("La descarga directa de PDF está disponible para contratos con plantilla HTML.", { status: 415 });
    }

    let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;
    try {
      const html = await buildContractHtmlDocument(contract, template);
      browser = await puppeteer.launch({
        args: chromium.args,
        executablePath: process.env.CHROME_EXECUTABLE_PATH || await chromium.executablePath(),
        headless: true,
      });
      const page = await browser.newPage();
      await page.emulateMediaType("print");
      await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images).map((image) =>
          image.decode().catch(() => undefined),
        ));
      });
      await page.evaluate(preparePdfContractAlignment);
      await page.addStyleTag({ content: `
        .c21-pdf-contract-title { text-align: center !important; }
        .c21-pdf-signature-block, .c21-pdf-signature-block * { text-align: center !important; }
      ` });

      const printPdf = () => page.pdf({
        format: "A4",
        preferCSSPageSize: true,
        printBackground: true,
        displayHeaderFooter: false,
        scale: 1,
      });
      let pdfBytes = await printPdf();

      if (pdfBytes.byteLength > MAX_PDF_BYTES) {
        for (const quality of [0.84, 0.68, 0.52]) {
          await page.evaluate(async (imageQuality) => {
            const images = Array.from(document.images).filter((image) =>
              image.src.startsWith("data:image/") && image.naturalWidth > 0 && image.naturalHeight > 0,
            );
            for (const image of images) {
              try {
                const bounds = image.getBoundingClientRect();
                const targetWidth = Math.max(96, Math.ceil(bounds.width * 2));
                const targetHeight = Math.max(96, Math.ceil(bounds.height * 2));
                const scale = Math.min(1, targetWidth / image.naturalWidth, targetHeight / image.naturalHeight);
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                const context = canvas.getContext("2d");
                if (!context) continue;
                context.fillStyle = "#ffffff";
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                image.src = canvas.toDataURL("image/jpeg", imageQuality);
              } catch {
                // Keep an image unchanged if the browser cannot safely convert it.
              }
            }
            await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
          }, quality);
          pdfBytes = await printPdf();
          if (pdfBytes.byteLength <= MAX_PDF_BYTES) break;
        }
      }

      if (pdfBytes.byteLength > MAX_PDF_BYTES) {
        return new NextResponse(
          "El PDF supera el límite de 1 MB incluso después de optimizar sus imágenes. Reduce el tamaño de las imágenes de la plantilla y vuelve a intentarlo.",
          { status: 413 },
        );
      }

      return new NextResponse(new Uint8Array(pdfBytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="contrato-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf"`,
          "Content-Length": String(pdfBytes.byteLength),
          "Cache-Control": "private, no-store",
        },
      });
    } catch (error) {
      console.error("Error generando PDF vectorial del contrato:", error);
      return new NextResponse("No se pudo generar el PDF. Inténtalo nuevamente.", { status: 500 });
    } finally {
      await browser?.close().catch((error) => console.error("No se pudo cerrar Chromium:", error));
    }
  });
}
