import { NextResponse } from "next/server";
import { getSession, isStaff, withSessionTenant } from "@/lib/auth";
import { listContracts, type Contract } from "@/lib/contracts";
import { stateLabel, typeLabel } from "@/lib/contract-types";
import { selectContractList, validContractListPeriod } from "@/lib/contract-list-filters";
import { buildContractListXlsx, buildDashboardXlsx } from "@/lib/dashboard-xlsx";
import { getDashboardExchangeRate } from "@/lib/dashboard-settings";
import { getCurrencyCatalog } from "@/lib/contract-currencies";
import { contractExpirationDate, UPCOMING_EXPIRY_WINDOW_DAYS } from "@/lib/contract-validity";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const timeZone = "America/La_Paz";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string | null): value is string {
  if (!value || !datePattern.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function boliviaDate(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDate(date: string, amount: number) {
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted.toISOString().slice(0, 10);
}

function dayDistance(from: string, to: string) {
  return Math.floor((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

function signedAt(contract: Contract) {
  const event = contract.history?.findLast((item) => item.changes.some((change) => /\ba firmado\s*$/i.test(change)));
  if (event?.at) return event.at;
  return contract.estado === "firmado" ? contract.updatedAt : undefined;
}

function countBy<T>(items: T[], getKey: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(getKey(item), (counts.get(getKey(item)) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function contractExportRows(contracts: Contract[]) {
  const contractHeader = ["Código", "Tipo de contrato", "Estado", "Asesor", "Cliente", "CI/NIT", "Inmueble", "Monto", "Divisa", "Fecha del contrato", "Vigencia", "Unidad de vigencia", "Comisión (%)", "Datos específicos", "Nota interna", "Creado el", "Actualizado el"];
  const contractRows = [
    contractHeader,
    ...[...contracts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((contract) => [
      contract.id,
      typeLabel(contract.tipo),
      stateLabel(contract.estado),
      contract.asesorNombre,
      contract.cliente,
      contract.clienteDoc,
      contract.propiedad,
      contract.monto,
      contract.moneda,
      contract.fecha,
      contract.vigenciaCantidad ?? "",
      contract.vigenciaUnidad ?? "",
      contract.comision ?? "",
      Object.entries(contract.extras).map(([key, value]) => `${key}: ${value}`).join(" | "),
      contract.notas,
      contract.createdAt,
      contract.updatedAt,
    ]),
  ];
  return contractRows;
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || !isStaff(session)) return new NextResponse("No autorizado", { status: 403 });

  return withSessionTenant(session, async () => {
    const query = new URL(request.url).searchParams;
    const format = query.get("format") ?? "csv";
    const fromParam = query.get("from");
    const toParam = query.get("to");
    if (format === "xlsx" && query.get("report") === "contracts") {
      if (!validContractListPeriod(fromParam ?? "", toParam ?? "")) {
        return new NextResponse("Selecciona un rango de fechas válido.", { status: 400 });
      }

      const contracts = selectContractList(await listContracts(), {
        q: query.get("q") ?? "",
        tipo: query.get("tipo") ?? "",
        estado: query.get("estado") ?? "",
        from: fromParam ?? "",
        to: toParam ?? "",
      });
      const workbook = buildContractListXlsx(contractExportRows(contracts));
      return new NextResponse(Uint8Array.from(workbook).buffer, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="contratos-${boliviaDate(new Date())}.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    if ((fromParam || toParam) && (!validDate(fromParam) || !validDate(toParam))) {
      return new NextResponse("Selecciona un rango de fechas válido.", { status: 400 });
    }
    if (fromParam && toParam && fromParam > toParam) {
      return new NextResponse("La fecha inicial debe ser anterior o igual a la fecha final.", { status: 400 });
    }

    const allContracts = await listContracts();
    const today = boliviaDate(new Date());
    const from = fromParam ?? (allContracts.length ? allContracts.map((item) => boliviaDate(new Date(item.createdAt))).sort()[0] : today);
    const to = toParam ?? today;
    const filteredContracts = fromParam && toParam
      ? allContracts.filter((contract) => {
          const created = boliviaDate(new Date(contract.createdAt));
          return created >= from && created <= to;
        })
      : allContracts;

    if (format === "xlsx") {
      const [currencyCatalog, exchangeRate] = await Promise.all([getCurrencyCatalog(), getDashboardExchangeRate()]);
      const signed = filteredContracts.filter((contract) => contract.estado === "firmado" && (() => {
        const date = signedAt(contract);
        if (!date) return false;
        const localDate = boliviaDate(new Date(date));
        return localDate >= from && localDate <= to;
      })());
      const reviewing = filteredContracts.filter((contract) => contract.estado === "revision").length;
      const rates = new Map(currencyCatalog.filter((currency) => currency.bobPerUnit !== null).map((currency) => [currency.code, currency.bobPerUnit as number]));
      const signedBob = signed.reduce((sum, contract) => sum + contract.monto * (rates.get(contract.moneda) ?? 0), 0);
      const signedUsd = signedBob / exchangeRate;
      const expiryThrough = shiftDate(today, UPCOMING_EXPIRY_WINDOW_DAYS);
      const expiring = allContracts.filter((contract) => {
        if (contract.estado === "anulado") return false;
        const expiry = contractExpirationDate(contract.fecha, contract.vigenciaCantidad, contract.vigenciaUnidad);
        return Boolean(expiry && expiry >= today && expiry <= expiryThrough);
      }).length;

      const totalDays = Math.max(1, dayDistance(from, to) + 1);
      const bucketCount = Math.min(8, totalDays);
      const activity = Array.from({ length: bucketCount }, (_, index) => {
        const startOffset = Math.floor(index * totalDays / bucketCount);
        const endOffset = Math.max(startOffset, Math.floor((index + 1) * totalDays / bucketCount) - 1);
        const start = shiftDate(from, startOffset);
        return {
          start,
          label: new Intl.DateTimeFormat("es-BO", { timeZone, day: "2-digit", month: "short" }).format(new Date(`${start}T12:00:00Z`)),
          created: 0,
          signed: 0,
        };
      });
      const bucketFor = (date: string) => Math.max(0, Math.min(bucketCount - 1, Math.floor(dayDistance(from, date) * bucketCount / totalDays)));
      for (const contract of allContracts) {
        const created = boliviaDate(new Date(contract.createdAt));
        if (created >= from && created <= to) activity[bucketFor(created)].created += 1;
        const signedDate = signedAt(contract);
        if (contract.estado === "firmado" && signedDate) {
          const localSigned = boliviaDate(new Date(signedDate));
          if (localSigned >= from && localSigned <= to) activity[bucketFor(localSigned)].signed += 1;
        }
      }

      const colors: Record<string, string> = { firmado: "#159570", revision: "#BEAF87", observado: "#E28B45", borrador: "#8792A2", anulado: "#DC2626" };
      const statuses = countBy(filteredContracts, (contract) => contract.estado).map(([key, count]) => ({
        key,
        label: stateLabel(key),
        count,
        color: colors[key] ?? "#A8A29E",
      }));
      const workbook = await buildDashboardXlsx({
        from,
        to,
        metrics: [
          { label: "Contratos registrados", value: filteredContracts.length },
          { label: "Aprobados en el periodo", value: signed.length },
          { label: "En revisión", value: reviewing },
          { label: "Monto aprobado (Bs.)", value: Number(signedBob.toFixed(2)) },
          { label: "Próximos a vencer", value: expiring },
          { label: "Monto aprobado (USD)", value: Number(signedUsd.toFixed(2)) },
        ],
        activity,
        statuses,
        contractRows: contractExportRows(filteredContracts),
      });
      const workbookBody = Uint8Array.from(workbook).buffer;
      return new NextResponse(workbookBody, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="dashboard-${from}-${to}.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const head = ["Código", "Tipo", "Estado", "Asesor", "Cliente", "CI/NIT", "Propiedad", "Monto", "Moneda", "Fecha", "Comisión %", "Datos específicos", "Notas", "Creado", "Actualizado"];
    const lines = filteredContracts.map((c) =>
      [c.id, typeLabel(c.tipo), stateLabel(c.estado), c.asesorNombre, c.cliente, c.clienteDoc, c.propiedad, c.monto, c.moneda, c.fecha, c.comision,
        Object.entries(c.extras).map(([k, v]) => `${k}: ${v}`).join(" | "), c.notas, c.createdAt, c.updatedAt].map(esc).join(","),
    );
    const csv = "\uFEFF" + [head.map(esc).join(","), ...lines].join("\r\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="contratos-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  });
}
