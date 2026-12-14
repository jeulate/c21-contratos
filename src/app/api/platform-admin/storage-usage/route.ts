import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getOfficeStorageUsage } from "@/lib/contract-evidence";
import { listOffices } from "@/lib/offices";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return new NextResponse("No autorizado", { status: 401 });
  if (!session.platformAdmin) return new NextResponse("Acceso restringido", { status: 403 });

  try {
    const offices = await listOffices();
    const entries = await Promise.all(offices.map(async (office) => {
      try {
        return [office.id, await getOfficeStorageUsage(office.id)] as const;
      } catch (error) {
        console.error(`No se pudo calcular el almacenamiento de ${office.name}:`, error);
        return [office.id, null] as const;
      }
    }));

    return NextResponse.json({ usage: Object.fromEntries(entries) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("No se pudo actualizar el almacenamiento de las oficinas:", error);
    return NextResponse.json({ error: "No se pudo consultar el almacenamiento." }, { status: 500 });
  }
}
