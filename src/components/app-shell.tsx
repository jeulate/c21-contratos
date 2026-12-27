"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LegalOfficeSwitcher } from "@/components/legal-office-forms";
import { HeaderNotifications } from "@/components/header-notifications";
import type { HeaderNotification } from "@/lib/header-notifications";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Role } from "@/lib/session";
import { SessionActivityMonitor } from "@/components/session-activity-monitor";

type AppLink = { href: string; label: string; icon: "dashboard" | "contracts" | "users" | "new" | "closures"; group?: string };

function Icon({ name, className = "h-5 w-5" }: { name: AppLink["icon"] | "home" | "menu" | "logout" | "chevron" | "collapse"; className?: string }) {
  const paths: Record<string, React.ReactNode> = {
    dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    contracts: <><path d="M7 3.75h7l4 4v12.5a1.75 1.75 0 0 1-1.75 1.75h-9.5A1.75 1.75 0 0 1 5 20.25V5.5a1.75 1.75 0 0 1 2-1.75Z" /><path d="M14 4v4h4M8.5 13h7m-7 3.5h7" /></>,
    users: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 11a3.5 3.5 0 0 0 0-7m4 16v-1.5a4 4 0 0 0-3-3.87" /></>,
    new: <><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 8v8m-4-4h8" /></>,
    closures: <><path d="M18.12 14.378a1.26 1.26 0 0 0-1.26-1.26h-.66a1.44 1.44 0 0 0-1.44 1.44v.254c0 .6.372 1.138.934 1.348l1.492.56c.562.21.934.748.934 1.348v.255a1.44 1.44 0 0 1-1.44 1.44h-.66a1.26 1.26 0 0 1-1.26-1.26m1.68 1.26v1.117m0-8.88v1.118m-6.435 6.802h-3.83a1.44 1.44 0 0 1-1.44-1.44v-1.259a4.32 4.32 0 0 1 4.32-4.32h.976m5.419-6.33a3.45 3.45 0 1 1-6.902 0 3.45 3.45 0 0 1 6.902 0Z" /></>,
    home: <><path d="m3 10 9-7 9 7M5 9v11h14V9" /><path d="M10 20v-6h4v6" /></>,
    menu: <><path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" /></>,
    logout: <><path strokeLinecap="round" strokeLinejoin="round" d="M10 17l5-5-5-5m5 5H3" /><path strokeLinecap="round" d="M12 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" /></>,
    chevron: <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />,
    collapse: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18m6-12-3 3 3 3" /></>,
  };

  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>{paths[name]}</svg>;
}

const roleName: Record<Role, string> = { admin: "Administrador", administrativo: "Administrativo", legal: "Legal", asesor: "Asesor" };

function isActiveLink(pathname: string, href: string) {
  return pathname === href ||
    (href === "/contratos" && pathname.startsWith("/contratos/") && pathname !== "/contratos/nuevo") ||
    (href === "/plantillas" && pathname.startsWith("/plantillas/"));
}

const pageName: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/notificaciones": "Notificaciones",
  "/configuracion-seo": "SEO del sitio",
  "/contratos": "Contratos",
  "/contratos/nuevo": "Nuevo contrato",
  "/usuarios": "Usuarios",
  "/empresas": "Oficinas",
  "/perfil": "Mi perfil",
  "/configuracion-contratos": "Configuración de contratos",
  "/gestion-contratos": "Contratos habilitados",
  "/cierres": "Gestión de cierres",
  "/cierres/nueva": "Declarar cierre",
  "/cierres/asesores": "Asesores de cierres",
  "/cierres/configuracion": "Configuración de cierres",
  "/plantillas": "Plantillas legales",
  "/plantillas/ventas": "Plantilla · Exclusiva de venta",
  "/plantillas/alquiler": "Plantilla · Exclusiva de alquiler",
  "/plantillas/anticretico": "Plantilla · Exclusiva de anticrético",
  "/plantillas/rural": "Plantilla · Exclusiva rural",
};

export function AppShell({
  children,
  user,
  links,
  logoutAction,
  officeSwitcher,
  notificationFeed,
}: {
  children: React.ReactNode;
  user: { name: string; username: string; role: Role; officeName?: string; platformAdmin?: boolean; avatarUrl?: string };
  links: AppLink[];
  logoutAction: () => Promise<void>;
  notificationFeed?: { officeId: string; notifications: HeaderNotification[] };
  officeSwitcher?: { offices: { id: string; name: string }[]; activeOfficeId: string };
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    Captaciones: ["/contratos", "/plantillas", "/configuracion-contratos", "/gestion-contratos"].some((route) => pathname === route || pathname.startsWith(`${route}/`)),
    "Gestión de cierres": pathname.startsWith("/cierres"),
    Cierres: pathname.startsWith("/cierres"),
  }));
  const advisorPageNames: Record<string, string> = { "/dashboard": "Panel", "/contratos": "Mis Contratos", "/perfil": "Mi Perfil" };
  const pageTitle = (user.role === "asesor" ? advisorPageNames[pathname] : undefined) ?? pageName[pathname] ?? (pathname.startsWith("/contratos/") ? "Detalle de contrato" : pathname.startsWith("/cierres/") ? "Detalle de cierre" : pathname.startsWith("/plantillas/") ? "Plantilla legal" : "C21 Contratos");
  const parentHref = ["/contratos", "/cierres", "/plantillas"].find((route) => pathname.startsWith(`${route}/`));
  const parentLabel = parentHref && (links.find((link) => link.href === parentHref)?.label ?? pageName[parentHref]);
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

  const identity = (
    <>
      <div className="hidden text-right sm:block">
        <p className="max-w-40 truncate text-sm font-semibold text-ink dark:text-white">{user.name}</p>
        <p className="max-w-48 truncate text-xs text-ink-mute dark:text-carbon-400">{user.platformAdmin ? "Administrador de plataforma" : `${roleName[user.role]} · ${user.officeName ?? ""}`}</p>
      </div>
      <div className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-gold-200 bg-gold-50 text-xs font-bold text-gold-700 dark:border-gold-500/30 dark:bg-gold-500/10 dark:text-gold-300" aria-label={`Usuario ${user.name}`}>
        {user.avatarUrl ? <Image src={user.avatarUrl} alt={`Foto de ${user.name}`} fill sizes="40px" unoptimized className="object-cover" /> : initials || "C21"}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-stone-50 text-ink dark:bg-carbon-950 dark:text-carbon-100 lg:flex">
      <SessionActivityMonitor logoutAction={logoutAction} />
      {mobileOpen && <button aria-label="Cerrar menú" className="fixed inset-0 z-40 bg-carbon-950/50 backdrop-blur-[1px] lg:hidden" onClick={() => setMobileOpen(false)} />}

      <aside aria-label="Barra lateral" className={`sidebar fixed inset-y-3 left-3 z-50 flex w-[min(19rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[1.75rem] border border-stone-200 bg-white dark:border-carbon-700 dark:bg-carbon-900 lg:sticky lg:top-3 lg:my-3 lg:ml-3 lg:h-[calc(100dvh-1.5rem)] lg:shrink-0 lg:translate-x-0 ${collapsed ? "lg:w-[76px]" : "lg:w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-[calc(100%+1.5rem)]"}`}>
        <div className={`flex h-[76px] shrink-0 items-center gap-3 border-b border-stone-100 dark:border-carbon-800 ${collapsed ? "px-3 lg:justify-center" : "px-6"}`}>
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold-500 text-sm font-bold tracking-tight text-white shadow-sm">C21</span>
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <p className="truncate text-sm font-semibold text-ink dark:text-white">Contratos</p>
            <p className="truncate text-xs text-ink-mute dark:text-carbon-400">{user.officeName ?? "Gestión de contratos"}</p>
          </div>
          <button onClick={() => setMobileOpen(false)} className="ml-auto rounded-lg p-2 text-ink-mute hover:bg-stone-100 dark:hover:bg-carbon-800 lg:hidden" aria-label="Cerrar menú">
            <span className="text-xl leading-none">×</span>
          </button>
        </div>

        <div className={`px-4 pb-2 pt-7 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-mute dark:text-carbon-500 ${collapsed ? "lg:hidden" : ""}`}>Espacio de trabajo</div>
        <nav aria-label="Navegación principal" className={`min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto py-3 ${collapsed ? "px-2" : "px-3"}`}>
          {links.map((link) => {
            if (link.group) {
              const groupLinks = links.filter((item) => item.group === link.group);
              if (link !== groupLinks[0]) return null;
              const groupActive = groupLinks.some((item) => isActiveLink(pathname, item.href));
              const groupOpen = openGroups[link.group] ?? false;
              return <div key={link.group}>
                <button type="button" title={collapsed ? link.group : undefined} aria-expanded={groupOpen} data-active={groupActive || undefined} onClick={() => { if (collapsed) setCollapsed(false); setOpenGroups((groups) => ({ ...groups, [link.group!]: collapsed || !groups[link.group!] })); }} className="sidebar-item group flex w-full items-center gap-3 px-3.5 py-3 text-left text-sm font-medium">
                  <Icon name={link.group === "Captaciones" ? "contracts" : "closures"} className="h-[19px] w-[19px] shrink-0" /> <span className={collapsed ? "lg:hidden" : ""}>{link.group}</span>
                  <span className={`ml-auto transition-transform ${groupOpen ? "rotate-90" : ""} ${collapsed ? "lg:hidden" : ""}`}><Icon name="chevron" className="h-4 w-4" /></span>
                </button>
                {groupOpen && (
                  <div className={`${collapsed ? "lg:hidden" : ""} ml-5 mt-1 space-y-1 border-l border-stone-200 pl-2 dark:border-carbon-700`}>
                    {groupLinks.map((child) => (
                      <Link
                        key={child.href}
                        href={child.href}
                        onClick={() => setMobileOpen(false)}
                        aria-current={isActiveLink(pathname, child.href) ? "page" : undefined}
                        className="sidebar-item sidebar-subitem block px-3 py-2 text-xs font-medium"
                      >
                        {child.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>;
            }
            const active = isActiveLink(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                title={collapsed ? link.label : undefined}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`sidebar-item group flex items-center gap-3 py-3 text-sm font-medium ${collapsed ? "px-3.5 lg:justify-center lg:px-2" : "px-3.5"}`}
              >
                <Icon name={link.icon} className="h-[19px] w-[19px] shrink-0" />
                <span className={collapsed ? "lg:hidden" : ""}>{link.label}</span>
                {active && <span className={`ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-gold-600 dark:bg-gold-400 ${collapsed ? "lg:hidden" : ""}`} />}
              </Link>
            );
          })}
        </nav>
        <div className="m-3 shrink-0 space-y-3 rounded-2xl border border-stone-200 p-3 dark:border-carbon-700 sm:hidden">
          <ThemeToggle variant="selector" />
          <form action={logoutAction}>
            <button type="submit" className="sidebar-item flex min-h-11 w-full items-center justify-center gap-2 border-t border-stone-200 px-3 py-2.5 text-sm font-medium text-ink-mute dark:border-white/10 dark:text-carbon-300" aria-label="Cerrar sesión"><Icon name="logout" className="h-[18px] w-[18px]" />Cerrar sesión</button>
          </form>
        </div>
        <button type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expandir menú" : "Contraer menú"} aria-pressed={collapsed} title={collapsed ? "Expandir menú" : "Contraer menú"} className="sidebar-item m-3 hidden h-10 shrink-0 items-center justify-center gap-2 border border-stone-200 lg:flex dark:border-carbon-700">
          <Icon name="collapse" className={`h-5 w-5 transition-transform ${collapsed ? "rotate-180" : ""}`} /><span className={collapsed ? "lg:hidden" : "text-xs"}>Contraer menú</span>
        </button>

      </aside>

      <div className="min-w-0 flex-1">
        <header className="workspace-header sticky top-3 z-30 mx-3 mt-3 flex min-h-[68px] flex-nowrap items-center gap-2 sm:min-h-[76px] rounded-[1.5rem] border px-3 py-3 sm:gap-3 sm:px-5 lg:px-6">
          <button onClick={() => setMobileOpen(true)} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-ink-soft hover:bg-stone-50 dark:border-carbon-700 dark:text-carbon-300 dark:hover:bg-carbon-800 lg:hidden" aria-label="Abrir menú">
            <Icon name="menu" />
          </button>
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink dark:text-white sm:hidden">{pageTitle}</p>
          <nav aria-label="Miga de pan" className="hidden min-w-0 text-sm text-ink-mute dark:text-carbon-400 sm:block">
            <ol className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <li className="shrink-0">
                {pathname === "/dashboard" ? (
                  <span aria-current="page" className="inline-flex items-center gap-1.5 font-semibold text-ink dark:text-carbon-100">
                    <Icon name="home" className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">{pageTitle}</span>
                  </span>
                ) : (
                  <Link href="/dashboard" className="inline-flex items-center gap-1.5 rounded-sm hover:text-gold-700 dark:hover:text-gold-300">
                    <Icon name="home" className="h-4 w-4" />
                    <span className="sr-only sm:not-sr-only">Inicio</span>
                  </Link>
                )}
              </li>
              {parentHref && parentLabel && (
                <li className="hidden min-w-0 items-center gap-2 sm:flex">
                  <Icon name="chevron" className="h-3.5 w-3.5 shrink-0" />
                  <Link href={parentHref} className="truncate rounded-sm hover:text-gold-700 dark:hover:text-gold-300">{parentLabel}</Link>
                </li>
              )}
              {pathname !== "/dashboard" && (
                <li aria-current="page" className="flex min-w-0 items-center gap-1.5 font-semibold text-ink dark:text-carbon-100">
                  <Icon name="chevron" className="h-3.5 w-3.5 shrink-0 text-ink-mute dark:text-carbon-400" />
                  <span className="truncate">{pageTitle}</span>
                </li>
              )}
            </ol>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden sm:inline-flex"><ThemeToggle /></span>
            {notificationFeed && <HeaderNotifications key={`${user.username}:${notificationFeed.officeId}`} {...notificationFeed} officeName={user.officeName} />}
            <span className="hidden h-8 w-px bg-stone-200 sm:block dark:bg-carbon-700" />
            {officeSwitcher ? (
              <LegalOfficeSwitcher key={officeSwitcher.activeOfficeId} {...officeSwitcher}>{identity}</LegalOfficeSwitcher>
            ) : identity}
            <form action={logoutAction} className="hidden sm:block">
              <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-ink-mute transition hover:bg-stone-100 hover:text-ink dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" aria-label="Cerrar sesión">
                <Icon name="logout" className="h-[18px] w-[18px]" /><span className="hidden xl:inline">Salir</span>
              </button>
            </form>
          </div>
        </header>

        <main className={`mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 ${pathname.startsWith("/plantillas/") ? "max-w-none lg:px-6 lg:py-6" : "max-w-[1600px] lg:px-8 lg:py-9"}`}>
          {pathname !== "/cierres/asesores" && pathname !== "/cierres/configuracion" && !((user.platformAdmin && pathname === "/dashboard") || (user.role === "asesor" && (pathname === "/dashboard" || pathname === "/cierres"))) && (
            <div className="mb-6 sm:mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700 dark:text-gold-300">Century 21 · Gestión</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white sm:text-[28px]">{pageTitle}</h1>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
