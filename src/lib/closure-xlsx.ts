import PizZip from "pizzip";
import type { Closure } from "@/lib/closures";
import { closureReferenceCode } from "@/lib/closure-presentation";

type Cell = string | number | null;
const esc = (value: unknown) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
function columnName(index: number) {
  let number = index + 1;
  let label = "";
  while (number > 0) {
    const remainder = (number - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    number = Math.floor((number - 1) / 26);
  }
  return label;
}
function cellXml(reference: string, value: Cell, style: number) {
  if (value === null || value === "") return "";
  const styleAttr = style ? ` s="${style}"` : "";
  return typeof value === "number" && Number.isFinite(value)
    ? `<c r="${reference}"${styleAttr}><v>${value}</v></c>`
    : `<c r="${reference}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
}

export function buildClosureXlsx(closures: Closure[], offices: Record<string, string>) {
  const headers = [
    "CÓDIGO CIERRE", "FECHA CIERRE", "ID INMUEBLE", "ASESOR CAPTADOR", "OFICINA CAPTADOR", "TEL. CAPTADOR",
    "ASESOR COLOCADOR", "OFICINA COLOCADOR", "TEL. COLOCADOR", "DIRECCIÓN DEL INMUEBLE", "TIPO DE INMUEBLE",
    "TIPO DE TRANSACCIÓN", "MONTO TRANSACCIÓN", "% BASE COMISIÓN", "BASE COMISIÓN", "% OFICINA NACIONAL",
    "PAGO OFICINA NACIONAL", "% OFICINA LOCAL / TEAM", "PAGO OFICINA LOCAL / TEAM", "% CATEGORÍA",
    "PAGO REAL ASESOR", "COMISIÓN TOTAL", "T.C.", "PROPIETARIO", "TEL. PROPIETARIO", "CLIENTE", "TEL. CLIENTE",
    "EXCLUSIVA", "CATEGORÍA", "TEAM", "ESTADO", "OBSERVACIÓN", "REGISTRADO POR", "OFICINA",
  ];
  const status = { pendiente_revision: "Pendiente de revisión", observado: "Observado", verificado: "Verificado", rechazado: "Rechazado", anulado: "Anulado" };
  const rows: Cell[][] = [
    ["CENTURY 21 · CONTROL DE CIERRES", ...Array(headers.length - 1).fill(null)],
    headers,
    ...closures.map((closure) => [
      closureReferenceCode(closure.id), closure.closingDate, closure.propertyId, closure.captadorName, closure.captadorOffice ?? "", closure.captadorPhone ?? "",
      closure.colocadorName, closure.colocadorOffice ?? "", closure.colocadorPhone ?? "", closure.propertyAddress,
      closure.propertyType ?? "", closure.transactionType, closure.transactionAmount, closure.commissionBasePercent ?? 0,
      closure.commissionBaseAmount ?? 0, closure.nationalOfficePercent, closure.nationalOfficePayment,
      closure.localOfficePercent, closure.localOfficePayment, closure.advisorCategoryPercent, closure.advisorPayment,
      closure.commissionAmount, closure.exchangeRate || 1, closure.ownerName, closure.ownerPhone, closure.clientName,
      closure.clientPhone, closure.exclusive ? "SI" : "NO", closure.categoryNameSnapshot ?? "", closure.teamNameSnapshot ?? "",
      status[closure.status], closure.rejectionReason ?? "", closure.registeredByName, offices[closure.officeId] ?? "",
    ]),
  ];
  const xmlRows = rows.map((row, rowIndex) => {
    const style = rowIndex === 0 ? 2 : rowIndex === 1 ? 1 : 0;
    const cells = row.map((value, columnIndex) => cellXml(`${columnName(columnIndex)}${rowIndex + 1}`, value, style)).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  const widths = headers.map((header, index) => index === 9 ? 38 : index === 3 || index === 6 || index === 31 || index === 32 ? 24 : Math.max(16, Math.min(26, header.length + 3)));
  const columns = widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
  const zip = new PizZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="Control de Cierres" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><color rgb="FF252526"/><name val="Outfit"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Outfit"/></font><font><b/><sz val="16"/><color rgb="FF252526"/><name val="Outfit"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBEAF87"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE7E5E4"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  zip.file("xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>${columns}</cols><sheetData>${xmlRows}</sheetData><autoFilter ref="A2:${columnName(headers.length - 1)}${Math.max(2, rows.length)}"/></worksheet>`);
  return zip.generate({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}
