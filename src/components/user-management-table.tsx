"use client";

import { useMemo, useState } from "react";
import { resetPassword, toggleUser } from "@/app/actions";
import { UserEditForm } from "@/components/user-edit-form";
import { CorporateSelect } from "@/components/corporate-select";

type ManagedUser = {
  username: string;
  name: string;
  role: "admin" | "administrativo" | "legal" | "asesor";
  active: boolean;
  officeId?: string;
  platformAdmin?: boolean;
};

const roleLabel: Record<ManagedUser["role"], string> = { admin: "Administrador", administrativo: "Administrativo", legal: "Legal", asesor: "Asesor" };

export function UserManagementTable({
  users,
  offices,
  currentUsername,
  platformAdmin,
  canManageRoles,
}: {
  users: ManagedUser[];
  offices: Array<{ id: string; name: string; status: "active" | "inactive" }>;
  currentUsername: string;
  platformAdmin: boolean;
  canManageRoles: boolean;
}) {
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const officeNames = useMemo(() => new Map(offices.map((office) => [office.id, office.name])), [offices]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return users;
    return users.filter((user) => [user.name, user.username, roleLabel[user.role], officeNames.get(user.officeId ?? "") ?? "", user.active ? "activo" : "desactivado"]
      .some((field) => field.toLocaleLowerCase().includes(normalized)));
  }, [officeNames, query, users]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visiblePage = Math.min(page, pageCount);
  const visibleUsers = filtered.slice((visiblePage - 1) * pageSize, visiblePage * pageSize);
  const editOffices = offices.map(({ id, name, status }) => ({ id, name, status }));

  return <>
    <div className="flex flex-col gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-end sm:justify-between sm:px-6">
      <div>
        <h2 className="text-sm font-semibold text-ink dark:text-white">Usuarios del equipo</h2>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{filtered.length} de {users.length} cuentas</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="user-search">Buscar usuarios</label>
        <input id="user-search" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Buscar por nombre, usuario, oficina o rol" className="input w-full sm:w-80" />
        <label className="flex items-center gap-2 text-xs text-ink-mute dark:text-carbon-400">Mostrar
          <CorporateSelect id="user-page-size" ariaLabel="Cantidad de usuarios por página" value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setPage(1); }} options={[10, 20, 50, 100].map((size) => ({ value: String(size), label: String(size) }))} containerClassName="w-24" triggerClassName="min-h-10" />
        </label>
      </div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1050px]">
        <thead className="border-b border-stone-200 bg-stone-50/70 dark:border-carbon-800 dark:bg-carbon-950/50">
          <tr><th className="th">Nombre</th><th className="th">Usuario</th>{platformAdmin && <th className="th">Oficina</th>}<th className="th">Rol</th><th className="th">Estado</th><th className="th">Nueva contraseña</th><th className="th">Edición</th><th className="th" /></tr>
        </thead>
        <tbody className="divide-y divide-stone-100 dark:divide-carbon-800">
          {visibleUsers.map((user) => {
            const protectedUser = Boolean(user.platformAdmin || user.username.toLowerCase() === currentUsername.toLowerCase() && platformAdmin);
            const restrictedUser = protectedUser || (!canManageRoles && user.role === "admin");
            return <tr key={user.username} className="transition hover:bg-stone-50/70 dark:hover:bg-carbon-800/50">
              <td className="td font-medium text-ink dark:text-carbon-100">{user.name}</td>
              <td className="td">{user.username}</td>
              {platformAdmin && <td className="td">{officeNames.get(user.officeId ?? "") ?? "Sin oficina"}</td>}
              <td className="td"><span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-ink-soft dark:bg-carbon-800 dark:text-carbon-300">{roleLabel[user.role]}</span></td>
              <td className="td"><span className={`inline-flex items-center gap-2 text-xs font-medium ${user.active ? "text-emerald-700 dark:text-emerald-400" : "text-ink-mute dark:text-carbon-400"}`}><span className={`h-1.5 w-1.5 rounded-full ${user.active ? "bg-emerald-500" : "bg-carbon-400"}`} />{user.active ? "Activo" : "Desactivado"}</span></td>
              <td className="td">{restrictedUser ? <span className="text-xs text-ink-mute dark:text-carbon-500">{protectedUser ? "Cuenta protegida" : "Solo administrador"}</span> : <form action={resetPassword.bind(null, user.username)} className="flex gap-2">
                <input name="password" type="password" minLength={8} placeholder="Mínimo 8 caracteres" className="input w-44" aria-label={`Nueva contraseña de ${user.username}`} />
                <button className="btn-ghost">Cambiar</button>
              </form>}</td>
              <td className="td">{restrictedUser ? <span className="text-xs text-ink-mute dark:text-carbon-500">{protectedUser ? "Cuenta de plataforma" : "Solo administrador"}</span> : <UserEditForm
                user={{ username: user.username, name: user.name, role: user.role, officeId: user.officeId }}
                offices={editOffices}
                allowOfficeSelection={platformAdmin}
                allowAdminRole={canManageRoles}
                isCurrentUser={user.username.toLowerCase() === currentUsername.toLowerCase()}
              />}</td>
              <td className="td">{!restrictedUser && user.username.toLowerCase() !== currentUsername.toLowerCase() && <form action={toggleUser.bind(null, user.username, !user.active)}><button className="btn-ghost">{user.active ? "Desactivar" : "Activar"}</button></form>}</td>
            </tr>;
          })}
          {visibleUsers.length === 0 && <tr><td colSpan={platformAdmin ? 8 : 7} className="px-5 py-10 text-center text-sm text-ink-mute dark:text-carbon-400">No se encontraron usuarios con esa búsqueda.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="flex flex-col gap-3 border-t border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <p className="text-xs text-ink-mute dark:text-carbon-400">{filtered.length === 0 ? "0 usuarios" : `Mostrando ${(visiblePage - 1) * pageSize + 1}–${Math.min(visiblePage * pageSize, filtered.length)} de ${filtered.length}`}</p>
      <div className="flex items-center gap-2">
        <button type="button" className="btn-ghost" disabled={visiblePage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Anterior</button>
        <span aria-live="polite" className="min-w-24 text-center text-xs text-ink-mute dark:text-carbon-400">Página {visiblePage} de {pageCount}</span>
        <button type="button" className="btn-ghost" disabled={visiblePage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Siguiente</button>
      </div>
    </div>
  </>;
}
