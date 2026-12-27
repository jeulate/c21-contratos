import { withSessionTenant } from "@/lib/auth";
import { listAdvisorContractNotifications, listContracts, listReadAdvisorReviewNotifications } from "@/lib/contracts";
import { listClosures, listUnreadClosureReviewNotifications } from "@/lib/closures";
import { closureReferenceCode, getLatestAdvisorReview } from "@/lib/closure-presentation";
import { getOffice } from "@/lib/offices";
import { redis } from "@/lib/redis";
import type { Session } from "@/lib/session";

export type HeaderNotification = {
  id: string;
  recordId: string;
  kind: "contract-pending" | "closure-pending" | "contract-response" | "closure-response";
  title: string;
  description: string;
  by: string;
  at: string;
  href: string;
  tone: "gold" | "green" | "red";
};

const readKey = (username: string) => `header-notifications:read:${username}`;

/** Office-scoped feed. Read markers identify the event, not just its record. */
export async function listHeaderNotifications(session: Session): Promise<HeaderNotification[]> {
  if (!session.officeId || session.platformAdmin) return [];
  return withSessionTenant(session, async () => {
    const office = await getOffice(session.officeId!);
    if (!office || office.status !== "active") return [];
    const advisor = session.role === "asesor";
    const reviewsClosures = session.role === "admin" || session.role === "administrativo";
    const [contracts, closures, readIds] = await Promise.all([
      listContracts(advisor ? { asesor: session.username } : {}),
      office.closuresEnabled && (advisor || reviewsClosures) ? listClosures() : Promise.resolve([]),
      redis.smembers(readKey(session.username)),
    ]);
    const notifications: HeaderNotification[] = [];
    if (advisor) {
      const [responses, legacyReadIds] = await Promise.all([
        listAdvisorContractNotifications(contracts),
        listReadAdvisorReviewNotifications(session.username),
      ]);
      const legacyRead = new Set(legacyReadIds);
      for (const response of responses) {
        if (legacyRead.has(response.id)) continue;
        const label = { observado: "Contrato observado", firmado: "Contrato aprobado", anulado: "Contrato anulado", respaldo: "Respaldo pendiente" }[response.status];
        notifications.push({
          id: `contract-response:${response.id}`, recordId: response.contractId, kind: "contract-response",
          title: label, description: `${response.client} · #${response.contractId}${response.message ? ` · ${response.message}` : ""}`,
          by: response.by, at: response.at,
          href: `/contratos/${encodeURIComponent(response.contractId)}${response.status === "respaldo" ? "#respaldo-firmado" : ""}`,
          tone: response.status === "firmado" ? "green" : response.status === "observado" ? "gold" : "red",
        });
      }
      for (const closure of listUnreadClosureReviewNotifications(closures, session.username)) {
        const review = getLatestAdvisorReview(closure)!;
        const label = { observado: "Cierre observado", verificado: "Cierre verificado", rechazado: "Cierre rechazado", anulado: "Cierre anulado", pendiente_revision: "Cierre en revisión" }[review.status];
        notifications.push({
          id: `closure-response:${closure.id}:${review.changedAt}:${review.status}`, recordId: closure.id, kind: "closure-response",
          title: label, description: `${closureReferenceCode(closure.id)} · ${closure.propertyAddress}${review.notes ? ` · ${review.notes}` : ""}`,
          by: review.changedBy, at: review.changedAt, href: `/cierres/${encodeURIComponent(closure.id)}`,
          tone: review.status === "verificado" ? "green" : review.status === "observado" ? "gold" : "red",
        });
      }
    } else if (["admin", "administrativo", "legal"].includes(session.role)) {
      for (const contract of contracts.filter((item) => item.estado === "revision")) {
        const submitted = contract.history.findLast((entry) => entry.changes.some((change) => /estado de \S+ a revision$/i.test(change) || change.replace(/\.$/, "") === "Contrato creado y enviado a revisión legal"));
        const at = submitted?.at ?? contract.createdAt;
        notifications.push({
          id: `contract-pending:${contract.id}:${at}`, recordId: contract.id, kind: "contract-pending",
          title: "Contrato por revisar", description: `${contract.cliente} · #${contract.id}`,
          by: contract.asesorNombre || contract.asesor, at, href: `/contratos/${encodeURIComponent(contract.id)}`, tone: "gold",
        });
      }
      for (const closure of closures.filter((item) => item.status === "pendiente_revision")) {
        const submitted = closure.history.findLast((entry) => entry.status === "pendiente_revision");
        const at = submitted?.changedAt ?? closure.createdAt;
        notifications.push({
          id: `closure-pending:${closure.id}:${at}`, recordId: closure.id, kind: "closure-pending",
          title: "Cierre por revisar", description: `${closureReferenceCode(closure.id)} · ${closure.propertyAddress}`,
          by: closure.registeredByName || closure.registeredBy, at, href: `/cierres/${encodeURIComponent(closure.id)}`, tone: "gold",
        });
      }
    }
    const read = new Set(readIds);
    return notifications.filter((item) => !read.has(item.id)).sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  });
}

export async function readHeaderNotification(session: Session, expectedOfficeId: string, id: string) {
  if (!session.officeId || session.officeId !== expectedOfficeId || session.platformAdmin) {
    return { error: "La oficina activa cambió. Actualiza los avisos antes de continuar." };
  }
  // Rebuild from trusted records so the client cannot acknowledge another user's notice or choose a destination.
  const notification = (await listHeaderNotifications(session)).find((item) => item.id === id);
  if (!notification) return { error: "Este aviso ya fue leído o cambió. Se actualizará la lista." };
  await withSessionTenant(session, async () => {
    if (notification.kind === "contract-response") {
      const sourceId = notification.id.slice("contract-response:".length);
      await redis.sadd(`contract-notifications:review-status:read:${session.username}`, sourceId);
      if (sourceId.endsWith(":firmado")) await redis.sadd(`contract-notifications:signed:read:${session.username}`, notification.recordId);
    }
    // A set update never rewrites the contract/closure or its review history.
    await redis.sadd(readKey(session.username), notification.id);
  });
  return { href: notification.href };
}
