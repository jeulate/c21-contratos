import { listHeaderNotifications } from "@/lib/header-notifications";
import { listActiveLegalOffices } from "@/lib/legal-office-access";
import { AppShell } from "@/components/app-shell";
import { requireSession, isStaff } from "@/lib/auth";
import { logout } from "../actions";
import { getUser } from "@/lib/users";
import { getOffice, listOffices } from "@/lib/offices";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const office = session.officeId ? await getOffice(session.officeId) : null;
  const hasEnabledClosureOffice = session.platformAdmin
    ? (await listOffices()).some((item) => item.closuresEnabled)
    : Boolean(office?.closuresEnabled);
  const isAdvisor = session.role === "asesor" && !session.platformAdmin;
  const isOfficeAdmin = !session.platformAdmin && (session.role === "admin" || session.role === "administrativo");
  const links = [
    ...(isStaff(session) || isAdvisor ? [{ href: "/dashboard", label: isAdvisor ? "Panel" : "Dashboard", icon: "dashboard" as const }] : []),
    ...(isAdvisor ? [
      { href: "/contratos/nuevo", label: "Nuevo contrato", icon: "new" as const, group: "Captaciones" },
      { href: "/contratos", label: "Mis Contratos", icon: "contracts" as const, group: "Captaciones" },
      ...(office?.closuresEnabled ? [
        { href: "/cierres/nueva", label: "Declarar cierre", icon: "closures" as const, group: "Cierres" },
        { href: "/cierres", label: "Mis Cierres", icon: "closures" as const, group: "Cierres" },
      ] : []),
      { href: "/perfil", label: "Mi Perfil", icon: "users" as const },
    ] : isOfficeAdmin ? [
      { href: "/contratos/nuevo", label: "Nuevo contrato", icon: "new" as const, group: "Captaciones" },
      { href: "/contratos", label: "Contratos", icon: "contracts" as const, group: "Captaciones" },
      { href: "/plantillas", label: "Plantillas legales", icon: "contracts" as const, group: "Captaciones" },
      { href: "/configuracion-contratos", label: "Configuración de contratos", icon: "contracts" as const, group: "Captaciones" },
      { href: "/gestion-contratos", label: "Contratos habilitados", icon: "contracts" as const, group: "Captaciones" },
      ...(session.role === "admin" && office?.closuresEnabled ? [
        { href: "/cierres", label: "Bandeja", icon: "closures" as const, group: "Gestión de cierres" },
        { href: "/cierres/asesores", label: "Asesores", icon: "users" as const, group: "Gestión de cierres" },
        { href: "/cierres/configuracion", label: "Configuración", icon: "contracts" as const, group: "Gestión de cierres" },
      ] : []),
      ...(session.role === "administrativo" && office?.closuresEnabled ? [
        { href: "/cierres", label: "Cierres de oficina", icon: "closures" as const, group: "Gestión de cierres" },
        { href: "/cierres/asesores", label: "Asesores", icon: "users" as const, group: "Gestión de cierres" },
        { href: "/cierres/configuracion", label: "Configuración", icon: "contracts" as const, group: "Gestión de cierres" },
      ] : []),
      { href: "/usuarios", label: "Usuarios", icon: "users" as const },
      { href: "/perfil", label: "Mi perfil", icon: "users" as const },
    ] : [
      { href: "/contratos", label: "Contratos", icon: "contracts" as const },
      ...(session.role !== "legal" ? [{ href: "/contratos/nuevo", label: "Nuevo contrato", icon: "new" as const }] : []),
      ...(session.role === "asesor" || session.role === "admin" || session.role === "administrativo" || session.role === "legal" ? [{ href: "/perfil", label: "Mi perfil", icon: "users" as const }] : []),
      ...(session.role === "admin" || session.role === "administrativo" || session.role === "legal" ? [{ href: "/plantillas", label: "Plantillas legales", icon: "contracts" as const }] : []),
      ...(session.role === "admin" || session.role === "administrativo" ? [{ href: "/configuracion-contratos", label: "Configuración de contratos", icon: "contracts" as const }] : []),
      ...(session.role === "admin" || session.role === "administrativo" ? [{ href: "/gestion-contratos", label: "Contratos habilitados", icon: "contracts" as const }] : []),
      ...(session.role === "admin" || session.role === "administrativo" ? [{ href: "/usuarios", label: "Usuarios", icon: "users" as const }] : []),
      ...(session.platformAdmin ? [{ href: "/empresas", label: "Empresas", icon: "users" as const }] : []),
      ...(session.platformAdmin && hasEnabledClosureOffice ? [{ href: "/cierres", label: "Cierres de oficinas", icon: "closures" as const }] : []),
      ...(session.platformAdmin ? [{ href: "/configuracion-seo", label: "SEO del sitio", icon: "contracts" as const }] : []),
    ]),
  ];
  const profileUser = session.role === "asesor" || session.role === "admin" || session.role === "administrativo" || session.role === "legal" ? await getUser(session.username) : null;

  const extraOffices = profileUser && session.role === "legal" ? await listActiveLegalOffices(profileUser) : [];
  const homeOffice = extraOffices.length && profileUser?.officeId
    ? (profileUser.officeId === office?.id ? office : await getOffice(profileUser.officeId))
    : null;
  const switcherOffices = homeOffice ? [homeOffice, ...extraOffices].map(({ id, name }) => ({ id, name })) : [];

  const notifications = await listHeaderNotifications(session);

  return (
    <AppShell
      user={{ name: session.name, username: session.username, role: session.role, officeName: office?.name, platformAdmin: session.platformAdmin, avatarUrl: profileUser?.advisorProfile?.photoId ? `/api/profile/avatar?id=${encodeURIComponent(profileUser.advisorProfile.photoId)}` : undefined }}
      links={links}
      notificationFeed={!session.platformAdmin && session.officeId ? { officeId: session.officeId, notifications } : undefined}
      officeSwitcher={switcherOffices.length > 1 && session.officeId
        ? { offices: switcherOffices, activeOfficeId: session.officeId }
        : undefined}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  );
}
