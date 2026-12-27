import PizZip from "pizzip";
import { CONTRACT_ACTIVITY_SERIES, type ContractActivityPoint } from "./contract-activity";

export type DashboardXlsxInput = {
  from: string;
  to: string;
  metrics: { label: string; value: string | number }[];
  activity: ContractActivityPoint[];
  statuses: { key: string; label: string; count: number; color: string }[];
  contractRows: (string | number | null)[][];
};

type CellValue = string | number | null;

const xml = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&apos;");

function columnName(index: number) {
  let value = index + 1;
  let result = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function cellXml(reference: string, value: CellValue, style = 0) {
  if (value === null || value === undefined || value === "") return "";
  const styleAttr = style ? ` s="${style}"` : "";
  if (typeof value === "number" && Number.isFinite(value)) return `<c r="${reference}"${styleAttr}><v>${value}</v></c>`;
  return `<c r="${reference}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

function worksheetXml(rows: CellValue[][], widths: number[], drawing = false, dashboard = false) {
  const rowXml = rows.map((row, rowIndex) => {
    const style = dashboard ? (rowIndex === 0 ? 2 : [3, 12].includes(rowIndex) ? 1 : 0) : (rowIndex === 0 ? 1 : 0);
    const cells = row.map((value, colIndex) => cellXml(`${columnName(colIndex)}${rowIndex + 1}`, value, style)).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  const columns = widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="20"/><cols>${columns}</cols><sheetData>${rowXml}</sheetData>${drawing ? '<drawing r:id="rId1"/>' : ""}
</worksheet>`;
}

function stringCache(values: string[]) {
  return `<c:strCache><c:ptCount val="${values.length}"/>${values.map((value, index) => `<c:pt idx="${index}"><c:v>${xml(value)}</c:v></c:pt>`).join("")}</c:strCache>`;
}

function numberCache(values: number[]) {
  return `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${values.map((value, index) => `<c:pt idx="${index}"><c:v>${Number.isFinite(value) ? value : 0}</c:v></c:pt>`).join("")}</c:numCache>`;
}

function chartTitle(title: string) {
  return `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:r><a:rPr lang="es-BO" sz="1400" b="1"/><a:t>${xml(title)}</a:t></a:r><a:endParaRPr lang="es-BO"/></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
}

function lineChartXml(activity: DashboardXlsxInput["activity"], startRow: number) {
  const endRow = startRow + activity.length - 1;
  const categoryFormula = `Dashboard!$A$${startRow}:$A$${endRow}`;
  const series = CONTRACT_ACTIVITY_SERIES.map((item, index) => ({
    name: item.label,
    column: columnName(index + 1),
    values: activity.map((point) => point[item.key]),
    color: item.color.slice(1),
  }));
  const seriesXml = series.map((item, index) => `<c:ser><c:idx val="${index}"/><c:order val="${index}"/>
<c:tx><c:strRef><c:f>Dashboard!$${item.column}$${startRow - 1}</c:f>${stringCache([item.name])}</c:strRef></c:tx>
<c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="${item.color}"/></a:solidFill><a:prstDash val="solid"/></a:ln></c:spPr>
<c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr><a:solidFill><a:srgbClr val="${item.color}"/></a:solidFill><a:ln><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:marker>
<c:cat><c:strRef><c:f>${categoryFormula}</c:f>${stringCache(activity.map((point) => point.label))}</c:strRef></c:cat>
<c:val><c:numRef><c:f>Dashboard!$${item.column}$${startRow}:$${item.column}$${endRow}</c:f>${numberCache(item.values)}</c:numRef></c:val>
<c:smooth val="0"/></c:ser>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<c:date1904 val="0"/><c:lang val="es-BO"/><c:chart>${chartTitle("Actividad de contratos")}
<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/><c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${seriesXml}<c:marker val="1"/><c:smooth val="0"/><c:axId val="1001"/><c:axId val="1002"/></c:lineChart>
<c:catAx><c:axId val="1002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="1001"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>
<c:valAx><c:axId val="1001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln><a:solidFill><a:srgbClr val="E7E5E4"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="1002"/><c:crosses val="autoZero"/><c:crossesAt val="0"/></c:valAx><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></c:spPr></c:plotArea>
<c:legend><c:legendPos val="b"/><c:layout/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:printSettings><c:headerFooter/><c:pageMargins l="0.25" r="0.25" t="0.5" b="0.5" header="0.2" footer="0.2"/></c:printSettings></c:chartSpace>`;
}

function doughnutChartXml(statuses: DashboardXlsxInput["statuses"], startRow: number) {
  const visible = statuses.length ? statuses : [{ key: "sin-datos", label: "Sin datos", count: 0, color: "CBD5E1" }];
  const endRow = startRow + visible.length - 1;
  const points = visible.map((status, index) => `<c:dPt><c:idx val="${index}"/><c:spPr><a:solidFill><a:srgbClr val="${status.color.replace("#", "")}"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:dPt>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<c:date1904 val="0"/><c:lang val="es-BO"/><c:chart>${chartTitle("Contratos por estado")}<c:plotArea><c:layout/><c:doughnutChart><c:varyColors val="1"/>
<c:ser><c:idx val="0"/><c:order val="0"/>${points}
<c:cat><c:strRef><c:f>Dashboard!$H$${startRow}:$H$${endRow}</c:f>${stringCache(visible.map((status) => status.label))}</c:strRef></c:cat>
<c:val><c:numRef><c:f>Dashboard!$I$${startRow}:$I$${endRow}</c:f>${numberCache(visible.map((status) => status.count))}</c:numRef></c:val>
</c:ser><c:firstSliceAng val="270"/><c:holeSize val="58"/></c:doughnutChart></c:plotArea><c:legend><c:legendPos val="r"/><c:layout/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/></c:chart></c:chartSpace>`;
}

function drawingXml(startRow: number) {
  const anchor = (fromCol: number, toCol: number, id: number, name: string, rel: string) => `<xdr:twoCellAnchor editAs="oneCell">
<xdr:from><xdr:col>${fromCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${startRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${toCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${startRow + 18}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id}" name="${name}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="${rel}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${anchor(0, 8, 2, "Actividad de contratos", "rId1")}${anchor(8, 16, 3, "Contratos por estado", "rId2")}</xdr:wsDr>`;
}

const workbookStyles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><color rgb="FF252526"/><name val="Outfit"/></font><font><b/><sz val="11"/><color rgb="FF252526"/><name val="Outfit"/></font><font><b/><sz val="18"/><color rgb="FF252526"/><name val="Outfit"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBEAF87"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE7E5E4"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" xfId="0"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1" xfId="0"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function buildContractListXlsx(rows: CellValue[][]) {
  const zip = new PizZip();
  const rel = "http://schemas.openxmlformats.org/package/2006/relationships";
  const officeRel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  zip.file("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${contentType}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${contentType}.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${contentType}.worksheet+xml"/></Types>`);
  zip.file("_rels/.rels", `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${officeRel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `<workbook xmlns="${main}" xmlns:r="${officeRel}"><sheets><sheet name="Contratos" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${officeRel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${officeRel}/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", workbookStyles);
  zip.file("xl/worksheets/sheet1.xml", worksheetXml(rows, (rows[0] ?? []).map(() => 22)));
  return zip.generate({ type: "uint8array", compression: "DEFLATE" });
}

export async function buildDashboardXlsx(input: DashboardXlsxInput) {
  const activity = input.activity.length ? input.activity : [{ label: "Sin datos", date: "", created: 0, signed: 0, canceled: 0, observed: 0, reviewing: 0 }];
  const statuses = input.statuses.length ? input.statuses : [{ key: "sin-datos", label: "Sin datos", count: 0, color: "#CBD5E1" }];
  const startActivity = 14;
  const startStatuses = 14;
  const summaryRows: CellValue[][] = [
    ["Dashboard de contratos · Century 21"],
    ["Periodo", `${input.from} — ${input.to}`],
    [],
    ["Indicador", "Valor"],
    ...input.metrics.map((metric) => [metric.label, metric.value]),
    [],
    [],
    ["Periodo", "Creados", "Aprobados", "Anulados", "Observados", "En revisión", null, "Estado", "Cantidad"],
    ...Array.from({ length: Math.max(activity.length, statuses.length) }, (_, index) => [
      activity[index]?.label ?? null,
      activity[index]?.created ?? null,
      activity[index]?.signed ?? null,
      activity[index]?.canceled ?? null,
      activity[index]?.observed ?? null,
      activity[index]?.reviewing ?? null,
      null,
      statuses[index]?.label ?? null,
      statuses[index]?.count ?? null,
    ]),
  ];
  // Keep the visible charts below the dashboard tables.
  while (summaryRows.length < 21) summaryRows.push([]);
  const contractRows: CellValue[][] = input.contractRows;
  const zip = new PizZip();
  const types = {
    rel: "http://schemas.openxmlformats.org/package/2006/relationships",
    officeRel: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  };
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/><Override PartName="/xl/charts/chart2.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
</Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${types.rel}"><Relationship Id="rId1" Type="${types.officeRel}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${types.officeRel}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  zip.file("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Reporte del dashboard de contratos</dc:title><dc:creator>Century 21 · Gestión</dc:creator><cp:lastModifiedBy>Century 21 · Gestión</cp:lastModifiedBy><dcterms:created xmlns:dcterms="http://purl.org/dc/terms/" xsi:type="dcterms:W3CDTF" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${new Date().toISOString()}</dcterms:created></cp:coreProperties>`);
  zip.file("docProps/app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Century 21 Gestión</Application><TitlesOfParts><vt:vector size="2" baseType="lpstr"><vt:lpstr>Dashboard</vt:lpstr><vt:lpstr>Contratos</vt:lpstr></vt:vector></TitlesOfParts></Properties>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${types.officeRel}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="20000" windowHeight="12000"/></bookViews><sheets><sheet name="Dashboard" sheetId="1" r:id="rId1"/><sheet name="Contratos" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="191029"/></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${types.rel}"><Relationship Id="rId1" Type="${types.officeRel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${types.officeRel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${types.officeRel}/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", workbookStyles);
  zip.file("xl/worksheets/sheet1.xml", worksheetXml(summaryRows, [30, 18, 18, 18, 18, 18, 4, 24, 16], true, true));
  zip.file("xl/worksheets/sheet2.xml", worksheetXml(contractRows, Array.from({ length: Math.max(1, ...contractRows.map((row) => row.length)) }, (_, index) => index === 0 ? 14 : index === 1 ? 22 : 20)));
  zip.file("xl/worksheets/_rels/sheet1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${types.rel}"><Relationship Id="rId1" Type="${types.officeRel}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);
  zip.file("xl/drawings/drawing1.xml", drawingXml(summaryRows.length + 1));
  zip.file("xl/drawings/_rels/drawing1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${types.rel}"><Relationship Id="rId1" Type="${types.officeRel}/chart" Target="../charts/chart1.xml"/><Relationship Id="rId2" Type="${types.officeRel}/chart" Target="../charts/chart2.xml"/></Relationships>`);
  zip.file("xl/charts/chart1.xml", lineChartXml(activity, startActivity));
  zip.file("xl/charts/chart2.xml", doughnutChartXml(statuses, startStatuses));
  return zip.generate({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}
