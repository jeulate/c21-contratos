import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, Role, Session, verifyLegalOffice, verifySession } from "./session";
import { getUser } from "./users";
import { ensureOfficeTenancyInitialized, getOffice, isOfficeAccessActive, isPlatformAdminUsername } from "./offices";
import { getLegalOfficeIds, LEGAL_OFFICE_COOKIE } from "./legal-office-access";
import { runWithTenantContext } from "./redis";

export async function getSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  const tokenSession = await verifySession(cookieStore.get(COOKIE)?.value);
  if (!tokenSession) return null;
  await ensureOfficeTenancyInitialized();
  const user = await getUser(tokenSession.username);
  if (!user || !user.active || !user.officeId) return null;
  const office = await getOffice(user.officeId);
  const platformAdmin = isPlatformAdminUsername(user.username) || user.platformAdmin === true;
  if (!platformAdmin && !isOfficeAccessActive(office)) return null;
  if (!office) return null;
  let activeOfficeId = office.id;
  const selectedOfficeId = await verifyLegalOffice(cookieStore.get(LEGAL_OFFICE_COOKIE)?.value, user.username);
  if (selectedOfficeId && selectedOfficeId !== office.id) {
    if (!(await getLegalOfficeIds(user)).includes(selectedOfficeId)) return null;
    const selectedOffice = await getOffice(selectedOfficeId);
    if (!isOfficeAccessActive(selectedOffice)) return null;
    activeOfficeId = selectedOfficeId;
  }
  return { username: user.username, name: user.name, role: user.role, officeId: activeOfficeId, platformAdmin };
}

/** Exige sesión y, opcionalmente, uno de los roles indicados. */
export async function requireSession(roles?: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (roles && !roles.includes(s.role)) redirect("/contratos");
  return s;
}

export async function requirePlatformAdmin(): Promise<Session> {
  const session = await requireSession();
  if (!session.platformAdmin) redirect("/dashboard");
  return session;
}

export const isStaff = (s: Session) => s.role === "admin" || s.role === "administrativo" || s.role === "legal";

/** Roles con acceso a aprobar, observar o anular contratos. */
export const canReviewContracts = (s: Session) => s.role === "admin" || s.role === "administrativo" || s.role === "legal";

/** Ejecuta lecturas y escrituras Redis dentro del espacio de la oficina autenticada. */
export function withSessionTenant<T>(session: Session, callback: () => T): T {
  if (!session.officeId) throw new Error("La sesión no tiene una oficina activa.");
  return runWithTenantContext(session.officeId, callback);
}
