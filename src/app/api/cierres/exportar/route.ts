import { NextResponse } from "next/server";
import { getSession, withSessionTenant } from "@/lib/auth";
import { getOffice, listOffices } from "@/lib/offices";
import { listClosures } from "@/lib/closures";
import { runWithTenantContext } from "@/lib/redis";
import { filterClosures, readClosureFilters } from "@/lib/closure-filters";
import { buildClosureXlsx } from "@/lib/closure-xlsx";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || !["admin", "administrativo"].includes(session.role)) return new NextResponse("No autorizado", { status: 403 });

  const filters = readClosureFilters(new URL(request.url).searchParams);
  if (!filters) return new NextResponse("Estado o periodo de exportación inválido.", { status: 400 });

  let closures;
  let offices: Record<string, string>;
  if (session.platformAdmin) {
    const enabledOffices = (await listOffices()).filter((office) => office.closuresEnabled);
    const results = await Promise.all(enabledOffices.map(async (office) => ({ office, closures: await runWithTenantContext(office.id, () => listClosures()) })));
    closures = results.flatMap(({ office, closures: items }) => items.map((closure) => ({ ...closure, officeId: office.id })));
    offices = Object.fromEntries(enabledOffices.map((office) => [office.id, office.name]));
  } else {
    if (!session.officeId) return new NextResponse("La sesión no tiene una oficina activa.", { status: 403 });
    const office = await getOffice(session.officeId);
    if (!office?.closuresEnabled) return new NextResponse("El módulo de cierres no está habilitado.", { status: 403 });
    closures = await withSessionTenant(session, () => listClosures());
    offices = { [office.id]: office.name };
  }

  const workbook = buildClosureXlsx(filterClosures(closures, filters).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), offices);
  return new NextResponse(Uint8Array.from(workbook).buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="control-cierres-c21-${new Date().toISOString().slice(0, 10)}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
