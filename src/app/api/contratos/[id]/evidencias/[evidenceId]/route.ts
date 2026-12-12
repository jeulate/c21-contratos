import { NextResponse } from "next/server";
import { getSession, isStaff } from "@/lib/auth";
import { withSessionTenant } from "@/lib/auth";
import { getContract } from "@/lib/contracts";
import { readContractEvidenceFile } from "@/lib/contract-evidence";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; evidenceId: string }> }) {
  const session = await getSession();
  if (!session) return new NextResponse("No autorizado", { status: 401 });
  return withSessionTenant(session, async () => {

  const { id, evidenceId } = await params;
  const contract = await getContract(id);
  if (!contract || (!isStaff(session) && contract.asesor !== session.username)) return new NextResponse("Contrato no encontrado", { status: 404 });
  const initialEvidence = contract.evidencias?.find((item) => item.id === evidenceId);
  const signedEvidence = contract.evidenciasFirmadas?.find((item) => item.id === evidenceId);
  const evidence = initialEvidence ?? signedEvidence;
  if (!evidence) return new NextResponse("Archivo no encontrado", { status: 404 });

  try {
    const file = await readContractEvidenceFile(contract.officeId ?? session.officeId!, contract.asesor, contract.id, evidence, Boolean(signedEvidence));
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": evidence.mimeType,
        "Content-Length": String(file.byteLength),
        "Content-Disposition": evidence.mimeType === "application/pdf"
          ? `inline; filename="${evidence.id}.pdf"; filename*=UTF-8''${encodeURIComponent(evidence.fileName)}`
          : `inline; filename="${evidence.id}.${evidence.mimeType.split("/")[1]}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("No se pudo leer el archivo adjunto.", { status: 404 });
  }
  });
}
