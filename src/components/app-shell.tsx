"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Role } from "@/lib/session";
import { SessionActivityMonitor } from "@/components/session-activity-monitor";

type AppLink = { href: string; label: string; icon: "dashboard" | "contracts" | "users" | "new" | "closures"; group?: string };

function Icon({ name, className = "h-5 w-5" }: { name: AppLink["icon"] | "menu" | "logout" | "chevron" | "collapse"; className?: string }) {
  const paths: Record<string, React.ReactNode> = {
    dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    contracts: <><path d="M7 3.75h7l4 4v12.5a1.75 1.75 0 0 1-1.75 1.75h-9.5A1.75 1.75 0 0 1 5 20.25V5.5a1.75 1.75 0 0 1 2-1.75Z" /><path d="M14 4v4h4M8.5 13h7m-7 3.5h7" /></>,
    users: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 11a3.5 3.5 0 0 0 0-7m4 16v-1.5a4 4 0 0 0-3-3.87" /></>,
    new: <><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 8v8m-4-4h8" /></>,
    closures: <><path d="M6 3.75h12a1.5 1.5 0 0 1 1.5 1.5v14.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V5.25A1.5 1.5 0 0 1 6 3.75Z" /><path d="M8 8h8M8 12h8M8 16h4" /><path d="M8 2v3m8-3v3" /></>,
    menu: <><path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" /></>,
    logout: <><path strokeLinecap="round" strokeLinejoin="round" d="M10 17l5-5-5-5m5 5H3" /><path strokeLinecap="round" d="M12 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" /></>,
    chevron: <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />,
    collapse: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M9 3v18m6-12-3 3 3 3" /></>,
  };

  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>{paths[name]}</svg>;
}

const roleName: Record<Role, string> = { admin: "Administrador", administrativo: "Administrativo", legal: "Legal", asesor: "Asesor" };
const pageName: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/contratos": "Contratos",
  "/contratos/nuevo": "Nuevo contrato",
  "/usuarios": "Usuarios",
  "/empresas": "Oficinas",
  "/perfil": "Mi perfil",
  "/configuracion-contratos": "Configuración de contratos",
  "/gestion-contratos": "Gestión de contratos",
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
}: {
  children: React.ReactNode;
  user: { name: string; username: string; role: Role; officeName?: string; platformAdmin?: boolean; avatarUrl?: string };
  links: AppLink[];
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [closuresOpen, setClosuresOpen] = useState(pathname.startsWith("/cierres"));
  const pageTitle = pageName[pathname] ?? (pathname.startsWith("/contratos/") ? "Detalle de contrato" : pathname.startsWith("/plantillas/") ? "Plantilla legal" : "C21 Contratos");
  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

  return (
    <div className="min-h-screen bg-stone-50 text-ink dark:bg-carbon-950 dark:text-carbon-100 lg:flex">
      <SessionActivityMonitor logoutAction={logoutAction} />
      {mobileOpen && <button aria-label="Cerrar menú" className="fixed inset-0 z-40 bg-carbon-950/50 backdrop-blur-[1px] lg:hidden" onClick={() => setMobileOpen(false)} />}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[min(19rem,86vw)] flex-col border-r border-stone-200 bg-white transition-all duration-200 dark:border-carbon-800 dark:bg-carbon-900 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${collapsed ? "lg:w-[76px]" : "lg:w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className={`flex h-[76px] items-center gap-3 border-b border-stone-100 dark:border-carbon-800 ${collapsed ? "px-3 lg:justify-center" : "px-6"}`}>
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
        <nav aria-label="Navegación principal" className={`flex-1 space-y-1 overflow-y-auto pb-4 ${collapsed ? "px-2" : "px-3"}`}>
          {links.map((link) => {
            if (link.group) {
              const groupLinks = links.filter((item) => item.group === link.group);
              if (link !== groupLinks[0]) return null;
              const groupActive = groupLinks.some((item) => pathname === item.href);
              return <div key={link.group}>
                <button type="button" title={collapsed ? link.group : undefined} aria-expanded={closuresOpen} onClick={() => { if (collapsed) { setCollapsed(false); setClosuresOpen(true); } else setClosuresOpen((open) => !open); }} className={`group flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 ${groupActive ? "bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300" : "text-ink-soft hover:bg-stone-50 dark:text-carbon-400 dark:hover:bg-carbon-800"}`}>
                  <Icon name="closures" className="h-[19px] w-[19px] shrink-0" /> <span className={collapsed ? "lg:hidden" : ""}>{link.group}</span>
                  <span className={`ml-auto transition-transform ${closuresOpen ? "rotate-90" : ""} ${collapsed ? "lg:hidden" : ""}`}><Icon name="chevron" className="h-4 w-4" /></span>
                </button>
                {closuresOpen && <div className={`${collapsed ? "lg:hidden" : ""} ml-5 mt-1 space-y-1 border-l border-stone-200 pl-2 dark:border-carbon-700`}>{groupLinks.map((child) => <Link key={child.href} href={child.href} onClick={() => setMobileOpen(false)} aria-current={pathname === child.href ? "page" : undefined} className={`block rounded-lg px-3 py-2 text-xs font-medium ${pathname === child.href ? "bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300" : "text-ink-mute hover:bg-stone-50 dark:text-carbon-400 dark:hover:bg-carbon-800"}`}>{child.label}</Link>)}</div>}
              </div>;
            }
            const active = pathname === link.href || (link.href === "/contratos" && pathname.startsWith("/contratos/") && pathname !== "/contratos/nuevo") || (link.href === "/plantillas" && pathname.startsWith("/plantillas/"));
            return (
              <Link
                key={link.href}
                href={link.href}
                title={collapsed ? link.label : undefined}
                onClick={() => setMobileOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl py-3 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 ${collapsed ? "justify-center px-2" : "px-3.5"} ${active ? "bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300" : "text-ink-soft hover:bg-stone-50 hover:text-ink dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white"}`}
              >
                <Icon name={link.icon} className={`h-[19px] w-[19px] shrink-0 ${active ? "text-gold-700 dark:text-gold-300" : "text-ink-mute group-hover:text-ink-soft dark:text-carbon-500"}`} />
                <span className={collapsed ? "lg:hidden" : ""}>{link.label}</span>
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold-600 dark:bg-gold-400" />}
              </Link>
            );
          })}
        </nav>
        <button type="button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expandir menú" : "Contraer menú"} aria-pressed={collapsed} title={collapsed ? "Expandir menú" : "Contraer menú"} className="m-3 hidden h-10 items-center justify-center gap-2 rounded-xl border border-stone-200 text-ink-soft transition hover:bg-stone-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 lg:flex dark:border-carbon-700 dark:hover:bg-carbon-800">
          <Icon name="collapse" className={`h-5 w-5 transition-transform ${collapsed ? "rotate-180" : ""}`} /><span className={collapsed ? "lg:hidden" : "text-xs"}>Contraer menú</span>
        </button>

      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[76px] items-center gap-3 border-b border-stone-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8 dark:border-carbon-800 dark:bg-carbon-900/95">
          <button onClick={() => setMobileOpen(true)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 text-ink-soft hover:bg-stone-50 dark:border-carbon-700 dark:text-carbon-300 dark:hover:bg-carbon-800 lg:hidden" aria-label="Abrir menú">
            <Icon name="menu" />
          </button>
          <div className="hidden items-center gap-2 text-sm text-ink-mute sm:flex dark:text-carbon-500">
            <span>Workspace</span><Icon name="chevron" className="h-4 w-4" /><span className="font-semibold text-ink dark:text-carbon-100">{pageTitle}</span>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <span className="hidden h-8 w-px bg-stone-200 sm:block dark:bg-carbon-700" />
            <div className="hidden text-right sm:block">
              <p className="max-w-40 truncate text-sm font-semibold text-ink dark:text-white">{user.name}</p>
              <p className="max-w-48 truncate text-xs text-ink-mute dark:text-carbon-400">{user.platformAdmin ? "Administrador de plataforma" : `${roleName[user.role]} · ${user.officeName ?? ""}`}</p>
            </div>
            <div className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-gold-200 bg-gold-50 text-xs font-bold text-gold-700 dark:border-gold-500/30 dark:bg-gold-500/10 dark:text-gold-300" aria-label={`Usuario ${user.name}`}>
              {user.avatarUrl ? <Image src={user.avatarUrl} alt={`Foto de ${user.name}`} fill sizes="40px" unoptimized className="object-cover" /> : initials || "C21"}
            </div>
            <form action={logoutAction}>
              <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-ink-mute transition hover:bg-stone-100 hover:text-ink dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" aria-label="Cerrar sesión">
                <Icon name="logout" className="h-[18px] w-[18px]" /><span className="hidden xl:inline">Salir</span>
              </button>
            </form>
          </div>
        </header>

        <main className={`mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 ${pathname.startsWith("/plantillas/") ? "max-w-none lg:px-6 lg:py-6" : "max-w-[1600px] lg:px-8 lg:py-9"}`}>
          {!((user.platformAdmin && pathname === "/dashboard") || (user.role === "asesor" && (pathname === "/dashboard" || pathname === "/cierres"))) && (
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
