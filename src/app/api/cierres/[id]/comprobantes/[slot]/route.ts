import { NextResponse } from "next/server";
import { getSession, withSessionTenant } from "@/lib/auth";
import { getClosure } from "@/lib/closures";
import { readClosureReceipt } from "@/lib/contract-evidence";
import { getOffice, listOffices } from "@/lib/offices";
import { runWithTenantContext } from "@/lib/redis";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; slot: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("No autorizado", { status: 401 });
  if (!session.officeId || !["admin", "administrativo", "asesor"].includes(session.role)) return new NextResponse("No autorizado", { status: 403 });
  const { id, slot: rawSlot } = await params;
  if (!["payment", "office", "team-leader"].includes(rawSlot)) return new NextResponse("Comprobante no encontrado", { status: 404 });
  const closure = session.platformAdmin
    ? await (async () => {
        for (const office of (await listOffices()).filter((item) => item.closuresEnabled)) {
          const found = await runWithTenantContext(office.id, () => getClosure(id));
          if (found) return found;
        }
        return null;
      })()
    : await (async () => {
        const office = await getOffice(session.officeId!);
        if (!office?.closuresEnabled) return null;
        return withSessionTenant(session, () => getClosure(id));
      })();
  if (!closure || (!session.platformAdmin && closure.officeId !== session.officeId) || (session.role === "asesor" && closure.registeredBy !== session.username)) return new NextResponse("Comprobante no encontrado", { status: 404 });
    const slot = rawSlot as "payment" | "office" | "team-leader";
    const evidence = slot === "payment" ? closure.paymentReceipt : slot === "office" ? closure.officeReceipt : closure.teamLeaderReceipt;
    if (!evidence) return new NextResponse("Comprobante no encontrado", { status: 404 });
    try {
      const bytes = await readClosureReceipt(closure.officeId, closure.registeredBy, closure.id, slot, evidence);
      return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": evidence.mimeType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `inline; filename="comprobante.${evidence.mimeType.split("/")[1]}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
    } catch {
      return new NextResponse("No se pudo leer el comprobante.", { status: 404 });
    }

}
