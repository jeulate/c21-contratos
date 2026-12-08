"use client";

import { useEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";

function scopePdfSelector(selector: string) {
  const parts = selector.split(",").map((part) => {
    const trimmed = part.trim();
    if (/^(html|body|:root)(?=$|[\s.#:[>+~])/.test(trimmed)) {
      return trimmed.replace(/^(html|body|:root)/, ".c21-pdf-export");
    }
    return `.c21-pdf-export ${trimmed}`;
  });
  return parts.join(",");
}

function collectPdfCssRules(rules: CSSRuleList): string {
  let css = "";
  for (const rule of Array.from(rules)) {
    if (rule.type === CSSRule.MEDIA_RULE) {
      const mediaRule = rule as CSSMediaRule;
      if (/\bprint\b/i.test(mediaRule.conditionText)) css += collectPdfCssRules(mediaRule.cssRules);
      continue;
    }
    if (rule.type === CSSRule.STYLE_RULE) {
      const styleRule = rule as CSSStyleRule;
      css += `${scopePdfSelector(styleRule.selectorText)}{${styleRule.style.cssText}}`;
      continue;
    }
    if (rule.type === CSSRule.FONT_FACE_RULE || rule.type === CSSRule.KEYFRAMES_RULE || rule.type === CSSRule.SUPPORTS_RULE) {
      if (rule.type === CSSRule.SUPPORTS_RULE) {
        css += collectPdfCssRules((rule as CSSSupportsRule).cssRules);
      } else {
        css += rule.cssText;
      }
    }
  }
  return css;
}

function preserveTemplateAlignment(source: HTMLElement, copy: HTMLElement) {
  const sourceElements = [source, ...Array.from(source.querySelectorAll<HTMLElement>("*"))];
  const copiedElements = [copy, ...Array.from(copy.querySelectorAll<HTMLElement>("*"))];
  const sourceWindow = source.ownerDocument.defaultView;
  if (!sourceWindow || sourceElements.length !== copiedElements.length) return;

  sourceElements.forEach((element, index) => {
    if (sourceWindow.getComputedStyle(element).textAlign === "center") {
      copiedElements[index].classList.add("c21-pdf-template-centered");
    }
  });
}

function preparePdfContractAlignment(contract: HTMLElement) {
  const normalizedText = (element: HTMLElement) => (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
  const textBlocks = Array.from(contract.querySelectorAll<HTMLElement>(
    "h1,h2,h3,h4,h5,h6,p,li,td,th,blockquote,div",
  )).filter((element) => {
    if (element.tagName !== "DIV") return true;
    const containsTextBlock = element.querySelector("h1,h2,h3,h4,h5,h6,p,li,td,th,blockquote");
    const hasDirectText = Array.from(element.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()),
    );
    return !containsTextBlock || hasDirectText;
  });

  const title = textBlocks.find((element) =>
    /^CONTRATO\b/i.test(normalizedText(element)) && normalizedText(element).length < 180,
  );
  title?.classList.add("c21-pdf-contract-title");

  const explicitSignatureBlocks = contract.querySelectorAll<HTMLElement>(
    ".c21-contract-signatures,[data-c21-signatures]",
  );
  explicitSignatureBlocks.forEach((element) => element.classList.add("c21-pdf-signature-block"));

  const hasExplicitSignatures = explicitSignatureBlocks.length > 0;
  if (!hasExplicitSignatures) {
    const isRoleLabel = (element: HTMLElement) =>
      /^(?:EL|LA)\s+(?:PROPIETARIO|PROPIETARIA|ASESOR|ASESORA)\s*[:.-]?\s*_*$/i.test(normalizedText(element));
    const roleLabels = textBlocks.filter(isRoleLabel);
    const signatureStart = roleLabels.at(0);

    if (signatureStart) {
      const signatureIndex = textBlocks.indexOf(signatureStart);
      for (const element of textBlocks.slice(signatureIndex)) {
        element.classList.add("c21-pdf-signature-block");
      }
      const dateBlock = textBlocks.slice(0, signatureIndex).reverse().find((element) =>
        /\b\d{1,2}\s+de\s+[a-záéíóú]+\s+de\s+\d{4}\b/i.test(normalizedText(element)),
      );
      dateBlock?.classList.add("c21-pdf-signature-block");

      const isSignatureRule = (element: HTMLElement) => {
        const text = normalizedText(element);
        if (/^[_\u2014\u2013\-\s]{3,}$/.test(text) || element.querySelector("hr")) return true;
        const elements = [element, ...Array.from(element.querySelectorAll<HTMLElement>("*"))];
        return elements.some((candidate) => {
          const style = candidate.ownerDocument.defaultView?.getComputedStyle(candidate);
          return Boolean(style && style.borderBottomStyle !== "none" && Number.parseFloat(style.borderBottomWidth) > 0);
        });
      };

      for (const label of roleLabels) {
        const labelRow = label.closest("tr");
        const table = label.closest("table");
        if (labelRow && table) {
          const rows = Array.from(table.querySelectorAll("tr"));
          const labelRowIndex = rows.indexOf(labelRow);
          const ruleRow = rows.slice(labelRowIndex + 1, labelRowIndex + 4).find((row) => {
            const cells = Array.from(row.querySelectorAll<HTMLElement>("td,th"));
            const hasRule = cells.some(isSignatureRule);
            return hasRule && cells.length > 0 && cells.every((cell) => !normalizedText(cell) || isSignatureRule(cell));
          });
          const rowParent = labelRow.parentElement;
          if (ruleRow && rowParent && rowParent === ruleRow.parentElement) {
            ruleRow.classList.add("c21-pdf-signature-block");
            rowParent.insertBefore(ruleRow, labelRow);
          }
          continue;
        }

        const labelParent = label.parentElement;
        const followingRule = labelParent && Array.from(labelParent.children)
          .slice(Array.from(labelParent.children).indexOf(label) + 1)
          .find((element): element is HTMLElement => isSignatureRule(element as HTMLElement));
        if (labelParent && followingRule) labelParent.insertBefore(followingRule, label);
      }
    }
  }
}

export function ContractDocumentPreview({ contractId, canDownload = true, canZoom = false }: { contractId: string; canDownload?: boolean; canZoom?: boolean }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const htmlFrameRef = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState("Cargando vista previa Word...");
  const [error, setError] = useState("");
  const [htmlDocument, setHtmlDocument] = useState("");
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!maximized) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMaximized(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [maximized]);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      try {
        setError("");
        setHtmlDocument("");
        setPageCount(null);
        const response = await fetch(`/api/contratos/${contractId}/document`, { cache: "no-store" });
        if (!response.ok) throw new Error(await response.text());
        if (response.headers.get("content-type")?.includes("text/html")) {
          const html = await response.text();
          if (!cancelled) {
            setHtmlDocument(html);
            setStatus("");
          }
          return;
        }
        const bytes = await response.arrayBuffer();
        if (cancelled || !bodyRef.current || !styleRef.current) return;
        bodyRef.current.replaceChildren();
        styleRef.current.replaceChildren();
        await renderAsync(bytes, bodyRef.current, styleRef.current, { className: "c21-contract-docx", inWrapper: true, breakPages: true });
        const pages = bodyRef.current.querySelectorAll("section.docx").length;
        if (pages) setPageCount(pages);
        if (!cancelled) setStatus("");
      } catch (cause) {
        if (!cancelled) {
          setStatus("");
          setError(cause instanceof Error ? cause.message : "No se pudo preparar la vista previa.");
        }
      }
    }
    void render();
    return () => { cancelled = true; };
  }, [contractId]);

  function measureHtmlPages() {
    const document = htmlFrameRef.current?.contentDocument;
    if (!document) return;
    const explicitPages = document.querySelectorAll(".docx-wrapper > section.docx, .page").length;
    const contentHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
    setPageCount(explicitPages || Math.max(1, Math.ceil(contentHeight / 1046)));
  }

  function printHtml() {
    const frameWindow = htmlFrameRef.current?.contentWindow;
    const frameDocument = htmlFrameRef.current?.contentDocument;
    const contract = frameDocument?.querySelector<HTMLElement>(".c21-print-document");
    if (contract && frameDocument) {
      preparePdfContractAlignment(contract);
      let style = frameDocument.getElementById("c21-print-signature-alignment") as HTMLStyleElement | null;
      if (!style) {
        style = frameDocument.createElement("style");
        style.id = "c21-print-signature-alignment";
        frameDocument.head.appendChild(style);
      }
      style.textContent = `
        .c21-pdf-contract-title { text-align: center !important; }
        .c21-pdf-signature-block, .c21-pdf-signature-block * { text-align: center !important; }
      `;
    }
    frameWindow?.focus();
    frameWindow?.print();
  }

  function printWordPreview() {
    const printWindow = window.open("", "_blank");
    if (!printWindow || !bodyRef.current || !styleRef.current) return;
    printWindow.opener = null;
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Contrato ${contractId}</title>${styleRef.current.innerHTML}<style>@media print{body{margin:0!important;background:#fff!important}.docx-wrapper{padding:0!important;background:#fff!important}}</style></head><body>${bodyRef.current.innerHTML}</body></html>`);
    printWindow.document.close();
    window.setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 300);
  }

  function printDocument() {
    if (htmlDocument) printHtml();
    else printWordPreview();
  }

  async function downloadPdf() {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setError("");
    let pdfRoot: HTMLDivElement | null = null;
    let pdfMain: HTMLElement | null = null;
    const headerLogos: Array<{ data: string; side: "left" | "right"; aspectRatio: number }> = [];
    try {
      const html2pdf = (await import("html2pdf.js")).default;
      pdfRoot = document.createElement("div");
      pdfRoot.className = "c21-pdf-export";
      Object.assign(pdfRoot.style, {
        position: "absolute",
        top: "0",
        left: "0",
        width: "210mm",
        minHeight: "297mm",
        boxSizing: "border-box",
        overflow: "visible",
        background: "#fff",
        color: "#111",
        opacity: "0",
        zIndex: "-1",
      });

      if (htmlDocument) {
        const sourceDocument = htmlFrameRef.current?.contentDocument;
        if (!sourceDocument) throw new Error("La vista previa HTML todavía no está lista.");
        const style = document.createElement("style");
        style.textContent = Array.from(sourceDocument.styleSheets).map((sheet) => {
          try { return collectPdfCssRules(sheet.cssRules); } catch { return ""; }
        }).join("\n") + `
          .c21-pdf-export .c21-print-document {
            padding-top: 0 !important;
            padding-bottom: 0 !important;
            line-height: 1.5 !important;
            text-align: justify !important;
            overflow: visible !important;
          }
          .c21-pdf-export .c21-contract-signatures,
          .c21-pdf-export [data-c21-signatures] {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .c21-pdf-export .c21-contract-closing,
          .c21-pdf-export [data-c21-closing] {
            break-inside: auto !important;
            page-break-inside: auto !important;
          }
          .c21-pdf-export .c21-print-document p,
          .c21-pdf-export .c21-print-document li,
          .c21-pdf-export .c21-print-document td,
          .c21-pdf-export .c21-print-document th,
          .c21-pdf-export .c21-print-document blockquote {
            line-height: 1.5 !important;
            text-align: justify !important;
            margin-block-start: 0 !important;
            margin-block-end: 1.5em !important;
            orphans: 3;
            widows: 3;
          }
          .c21-pdf-export .c21-print-document h1,
          .c21-pdf-export .c21-print-document h2,
          .c21-pdf-export .c21-print-document h3,
          .c21-pdf-export .c21-print-document h4,
          .c21-pdf-export .c21-print-document h5,
          .c21-pdf-export .c21-print-document h6 {
            line-height: 1.5 !important;
          }
          .c21-pdf-export .c21-print-document .c21-pdf-template-centered,
          .c21-pdf-export .c21-print-document .c21-pdf-template-centered * {
            text-align: center !important;
          }
          .c21-pdf-export .c21-print-document .c21-pdf-contract-title {
            text-align: center !important;
          }
          .c21-pdf-export .c21-print-document .c21-pdf-signature-block,
          .c21-pdf-export .c21-print-document .c21-pdf-signature-block * {
            text-align: center !important;
          }
          .c21-pdf-export .c21-print-document > .c21-print-header { display: none !important; }
        `;
        pdfRoot.appendChild(style);
        const watermark = sourceDocument.body.querySelector(".c21-print-watermark")?.cloneNode(true);
        if (watermark) pdfRoot.appendChild(watermark);
        const main = sourceDocument.body.querySelector(".c21-print-document")?.cloneNode(true);
        if (!main || main.nodeType !== Node.ELEMENT_NODE) throw new Error("No se encontró el contenido del contrato para generar el PDF.");
        pdfMain = main as HTMLElement;
        const sourceMain = sourceDocument.body.querySelector<HTMLElement>(".c21-print-document");
        if (sourceMain) preserveTemplateAlignment(sourceMain, pdfMain);
        pdfRoot.appendChild(pdfMain);
      } else {
        if (!bodyRef.current || !styleRef.current) throw new Error("La vista previa Word todavía no está lista.");
        pdfRoot.innerHTML = `${styleRef.current.innerHTML}${bodyRef.current.innerHTML}`;
      }

      document.body.appendChild(pdfRoot);
      if (pdfMain) preparePdfContractAlignment(pdfMain);
      await document.fonts.ready;
      await Promise.all(Array.from(pdfRoot.querySelectorAll("img")).map(async (image) => {
        if (!image.complete) await new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        });
        if (image.complete && image.naturalWidth > 0 && typeof image.decode === "function") {
          await image.decode().catch(() => undefined);
        }
      }));

      if (htmlDocument) {
        for (const image of Array.from(pdfRoot.querySelectorAll<HTMLImageElement>(".c21-print-header img"))) {
          if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) continue;
          const side = image.classList.contains("c21-print-header__right") ? "right" : "left";
          const maxLogoWidth = side === "right" ? 150 : 360;
          const maxLogoHeight = 120;
          const resizeFactor = Math.min(1, maxLogoWidth / image.naturalWidth, maxLogoHeight / image.naturalHeight);
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * resizeFactor));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * resizeFactor));
          const context = canvas.getContext("2d");
          if (!context) continue;
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          headerLogos.push({
            data: canvas.toDataURL("image/jpeg", 0.72),
            side,
            aspectRatio: image.naturalWidth / image.naturalHeight,
          });
        }
      }

      const pageHeightPx = Math.floor(((297 - 22 - 20) * 96) / 25.4);
      const rootTop = pdfRoot.getBoundingClientRect().top;
      const closingElement = pdfMain?.querySelector<HTMLElement>(".c21-contract-closing,[data-c21-closing]");
      const breakElements = Array.from(pdfMain?.querySelectorAll<HTMLElement>(".page-break") ?? []);
      if (closingElement) breakElements.push(closingElement);
      for (const element of new Set(breakElements)) {
        const top = element.getBoundingClientRect().top - rootTop;
        const offset = ((top % pageHeightPx) + pageHeightPx) % pageHeightPx;
        if (offset > 4 && offset < pageHeightPx - 4) element.dataset.c21PdfBreakBefore = "true";
      }
      const pageBreakBefore = pdfMain?.querySelector('[data-c21-pdf-break-before="true"]')
        ? ['[data-c21-pdf-break-before="true"]']
        : [];
      const baseOptions = {
        margin: [22, 0, 20, 0] as [number, number, number, number],
        filename: `contrato-${contractId.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`,
        image: { type: "jpeg" as const, quality: 0.5 },
        html2canvas: {
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          logging: false,
          onclone: (clonedDocument: Document) => {
            const clonedRoot = clonedDocument.querySelector<HTMLElement>(".html2pdf__container .c21-pdf-export");
            if (!clonedRoot) return;
            clonedRoot.style.position = "relative";
            clonedRoot.style.top = "auto";
            clonedRoot.style.left = "auto";
            clonedRoot.style.opacity = "1";
            clonedRoot.style.zIndex = "auto";
          },
        },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" as const, compress: true },
        pagebreak: {
          mode: ["legacy"],
          before: pageBreakBefore,
        },
      };
      const compressionProfiles = [
        { scale: 1, quality: 0.5 },
        { scale: 0.85, quality: 0.4 },
        { scale: 0.7, quality: 0.3 },
        { scale: 0.55, quality: 0.2 },
      ];
      const maxPdfBytes = 1_000_000;
      let lastPdfBytes = 0;
      for (const profile of compressionProfiles) {
        const worker = html2pdf().set({
          ...baseOptions,
          image: { type: "jpeg" as const, quality: profile.quality },
          html2canvas: { ...baseOptions.html2canvas, scale: profile.scale },
        }).from(pdfRoot);
        await worker.toPdf();
        const pdf = await worker.get("pdf");
        const pageWidth = pdf.internal.pageSize.getWidth();
        for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
          pdf.setPage(page);
          for (const logo of headerLogos) {
            const maxWidth = logo.side === "left" ? 46 : 12;
            const width = Math.min(maxWidth, 11 * logo.aspectRatio);
            const height = width / logo.aspectRatio;
            const x = logo.side === "left" ? 20 : pageWidth - 20 - width;
            pdf.addImage(logo.data, "JPEG", x, 7, width, height);
          }
        }
        const blob = pdf.output("blob") as Blob;
        lastPdfBytes = blob.size;
        if (blob.size <= maxPdfBytes) {
          pdf.save(baseOptions.filename);
          return;
        }
      }
      throw new Error(`El PDF pesa ${(lastPdfBytes / (1024 * 1024)).toFixed(2)} MB incluso con la compresión máxima. Se canceló la descarga para respetar el límite de 1 MB.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo generar el archivo PDF.");
    } finally {
      pdfRoot?.remove();
      setDownloadingPdf(false);
    }
  }

  return (
    <section className={maximized ? "fixed inset-0 z-[130] flex flex-col overflow-hidden bg-white text-ink dark:bg-carbon-950 dark:text-white" : "panel overflow-hidden"}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold text-ink dark:text-white">Vista previa del contrato</h2>
          <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Se genera con la versión de plantilla asignada a este contrato.</p>
          {pageCount !== null && <p className="mt-1 text-xs font-medium text-gold-800 dark:text-gold-300">{pageCount} {pageCount === 1 ? "página" : "páginas"}{htmlDocument ? " · A4 vertical · impresión" : " · formato definido en Word"}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canZoom && !status && <div className="flex items-center gap-1 rounded-xl border border-stone-200 p-1 dark:border-carbon-700" aria-label="Controles de zoom del contrato">
            <button type="button" onClick={() => setZoom((value) => Math.max(0.75, Number((value - 0.25).toFixed(2))))} disabled={zoom <= 0.75} aria-label="Alejar contrato" className="rounded-lg px-2.5 py-1.5 text-sm hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-carbon-800">−</button>
            <span className="min-w-12 text-center text-xs font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((value) => Math.min(2.5, Number((value + 0.25).toFixed(2))))} disabled={zoom >= 2.5} aria-label="Ampliar contrato" className="rounded-lg px-2.5 py-1.5 text-sm hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-carbon-800">+</button>
            <button type="button" onClick={() => setZoom(1)} aria-label="Restablecer zoom del contrato" className="rounded-lg px-2 py-1.5 text-xs font-medium hover:bg-stone-100 dark:hover:bg-carbon-800">Restablecer</button>
          </div>}
          {canZoom && !status && <button type="button" onClick={() => setMaximized((value) => !value)} aria-label={maximized ? "Restaurar vista del contrato" : "Maximizar vista del contrato"} className="btn-ghost">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4"><path d={maximized ? "M7 3v4H3M13 3v4h4M7 17v-4H3m10 4v-4h4" : "M3 7V3h4m6 0h4v4M3 13v4h4m6 0h4v-4"} strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{maximized ? "Restaurar" : "Maximizar"}</span>
          </button>}
          {canDownload && !status && <>
            <button type="button" className="btn-ghost" onClick={printDocument}>Imprimir</button>
            <button type="button" className="btn" disabled={downloadingPdf} onClick={downloadPdf}>{downloadingPdf ? "Generando PDF…" : "Descargar PDF"}</button>
          </>}
          {!canDownload && <p className="text-right text-xs font-medium text-ink-mute dark:text-carbon-400">La descarga estará disponible cuando Legal marque el contrato como firmado.</p>}
        </div>
      </div>
      {canDownload && !status && <p className="border-b border-stone-100 px-5 py-2 text-xs text-ink-mute dark:border-carbon-800 dark:text-carbon-400 sm:px-6">El archivo PDF se genera y descarga directamente.</p>}
      {status && <p className="p-5 text-sm text-ink-mute dark:text-carbon-400">{status}</p>}
      {error && <p role="alert" className="p-5 text-sm text-red-700">{error}</p>}
      {htmlDocument && <div className={`${maximized ? "min-h-0 flex-1" : "max-h-[80vh]"} overflow-auto bg-stone-100 p-3 dark:bg-carbon-950 sm:p-6`}>
        <iframe ref={htmlFrameRef} title="Vista previa imprimible del contrato" srcDoc={htmlDocument} sandbox="allow-same-origin allow-modals" onLoad={measureHtmlPages} className={`${maximized ? "h-full min-h-[75vh]" : "h-[75vh]"} w-full origin-top-left rounded-lg border border-stone-200 bg-white dark:border-carbon-700`} style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }} />
      </div>}
      {!htmlDocument && <div className={`${maximized ? "min-h-0 flex-1" : "max-h-[80vh]"} overflow-auto bg-stone-100 p-3 dark:bg-carbon-950 sm:p-6`}>
        <div ref={styleRef} />
        <div ref={bodyRef} className="origin-top-left" style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }} />
      </div>}
    </section>
  );
}
