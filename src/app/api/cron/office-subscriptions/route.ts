import { NextResponse } from "next/server";
import { listOffices } from "@/lib/offices";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("No autorizado", { status: 401 });
  }

  try {
    const offices = await listOffices();
    return NextResponse.json({ ok: true, officesChecked: offices.length });
  } catch (error) {
    console.error("No se pudieron sincronizar las fechas de suscripción.", error);
    return new NextResponse("No se pudieron sincronizar las suscripciones.", { status: 500 });
  }
}
