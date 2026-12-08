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
  const links = [
    ...(isStaff(session) || session.role === "asesor" ? [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" as const }] : []),
    { href: "/contratos", label: "Contratos", icon: "contracts" as const },
    ...(session.role !== "legal" ? [{ href: "/contratos/nuevo", label: "Nuevo contrato", icon: "new" as const }] : []),
    ...(session.role === "asesor" || session.role === "admin" || session.role === "administrativo" || session.role === "legal" ? [{ href: "/perfil", label: "Mi perfil", icon: "users" as const }] : []),
    ...(session.role === "admin" || session.role === "administrativo" || session.role === "legal" ? [{ href: "/plantillas", label: "Plantillas legales", icon: "contracts" as const }] : []),
    ...(session.role === "admin" || session.role === "administrativo" ? [{ href: "/configuracion-contratos", label: "Configuración de contratos", icon: "contracts" as const }] : []),
    ...(session.role === "admin" || session.role === "administrativo" ? [{ href: "/gestion-contratos", label: "Gestión de contratos", icon: "contracts" as const }] : []),
    ...(session.role === "admin" || session.role === "administrativo" ? [{ href: "/usuarios", label: "Usuarios", icon: "users" as const }] : []),
    ...(session.platformAdmin ? [{ href: "/empresas", label: "Empresas", icon: "users" as const }] : []),
    ...(session.platformAdmin && hasEnabledClosureOffice ? [{ href: "/cierres", label: "Cierres de oficinas", icon: "closures" as const }] : []),
    ...(session.role === "admin" && !session.platformAdmin && office?.closuresEnabled ? [
      { href: "/cierres", label: "Bandeja", icon: "closures" as const, group: "Gestión de cierres" },
      { href: "/cierres/asesores", label: "Asesores", icon: "users" as const, group: "Gestión de cierres" },
      { href: "/cierres/configuracion", label: "Configuración", icon: "contracts" as const, group: "Gestión de cierres" },
    ] : []),
    ...(session.role === "administrativo" && !session.platformAdmin && office?.closuresEnabled ? [
      { href: "/cierres", label: "Cierres de oficina", icon: "closures" as const, group: "Gestión de cierres" },
      { href: "/cierres/asesores", label: "Asesores", icon: "users" as const, group: "Gestión de cierres" },
      { href: "/cierres/configuracion", label: "Configuración", icon: "contracts" as const, group: "Gestión de cierres" },
    ] : []),
    ...(session.role === "asesor" && !session.platformAdmin && office?.closuresEnabled ? [
      { href: "/cierres", label: "Mis cierres", icon: "closures" as const },
      { href: "/cierres/nueva", label: "Declarar cierre", icon: "closures" as const },
    ] : []),
  ];
  const profileUser = session.role === "asesor" || session.role === "admin" || session.role === "administrativo" || session.role === "legal" ? await getUser(session.username) : null;

  return (
    <AppShell
      user={{ name: session.name, username: session.username, role: session.role, officeName: office?.name, platformAdmin: session.platformAdmin, avatarUrl: profileUser?.advisorProfile?.photoId ? `/api/profile/avatar?id=${encodeURIComponent(profileUser.advisorProfile.photoId)}` : undefined }}
      links={links}
      logoutAction={logout}
    >
      {children}
    </AppShell>
  );
}
