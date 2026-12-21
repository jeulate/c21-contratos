"use client";

import { ModalViewport } from "@/components/modal-viewport";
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
  lastLoginAt?: string;
  loginCount?: number;
};

const roleLabel: Record<ManagedUser["role"], string> = { admin: "Administrador", administrativo: "Administrativo", legal: "Legal", asesor: "Asesor" };

function PasswordResetForm({ username }: { username: string }) {
  const [showPassword, setShowPassword] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const action = resetPassword.bind(null, username);

  return <form action={action} id={`reset-password-${username}`} className="flex min-w-[15rem] items-center gap-2" onSubmit={(event) => {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.name === "confirmed") {
      setConfirming(false);
      setShowPassword(false);
      return;
    }
    event.preventDefault();
    event.currentTarget.querySelector<HTMLInputElement>('[name="password"]')?.blur();
    setConfirming(true);
  }}>
    <div className="relative min-w-0 flex-1">
      <input name="password" type={showPassword ? "text" : "password"} minLength={8} required placeholder="Mínimo 8 caracteres" className="input w-full pr-12" autoComplete="new-password" aria-label={`Nueva contraseña de ${username}`} />
      <button type="button" className="absolute inset-y-0 right-1 inline-flex w-9 items-center justify-center rounded-lg text-ink-mute transition hover:bg-stone-100 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
        {showPassword
              ? <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 10s2.9-5.5 8.5-5.5 8.5 5.5 8.5 5.5-2.9 5.5-8.5 5.5S1.5 10 1.5 10Z" /><circle cx="10" cy="10" r="2.2" /></svg>
              : <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m3 3 14 14M8.6 8.7a2 2 0 0 0 2.7 2.7" /><path d="M6.8 5.2A8.8 8.8 0 0 1 10 4.5c5.6 0 8.5 5.5 8.5 5.5a13 13 0 0 1-3 3.6M4.4 6.4C2.5 7.8 1.5 10 1.5 10s2.9 5.5 8.5 5.5c.9 0 1.7-.2 2.4-.5" /></svg>}
      </button>
    </div>
    <button type="submit" className="btn-ghost">Cambiar</button>
    {confirming && <ModalViewport className="fixed inset-0 z-[110] flex items-center justify-center bg-carbon-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby={`password-confirm-title-${username}`} className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-2xl dark:border-carbon-700 dark:bg-carbon-950">
        <h3 id={`password-confirm-title-${username}`} className="text-lg font-semibold text-ink dark:text-white">Confirmar cambio de contraseña</h3>
        <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">¿Deseas cambiar la contraseña de <span className="font-medium text-ink dark:text-white">{username}</span>? La contraseña nueva se guardará al confirmar.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>Cancelar</button>
          <button type="submit" form={`reset-password-${username}`} name="confirmed" value="yes" className="btn">Confirmar cambio</button>
        </div>
      </section>
    </ModalViewport>}
  </form>;
}

function UserStatusToggle({ user }: { user: Pick<ManagedUser, "username" | "name" | "active"> }) {
  const [confirming, setConfirming] = useState(false);
  const nextActive = !user.active;
  const actionLabel = nextActive ? "Activar" : "Desactivar";

  return <>
    <label className="inline-flex cursor-pointer items-center" title={`${actionLabel} cuenta de ${user.username}`}>
      <span className="sr-only">{actionLabel} cuenta de {user.username}</span>
      <input
        type="checkbox"
        role="switch"
        checked={user.active}
        onChange={() => setConfirming(true)}
        className="peer sr-only"
        aria-label={`${actionLabel} cuenta de ${user.username}`}
        aria-checked={user.active}
      />
      <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-carbon-300 transition-colors peer-checked:bg-gold-600 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-600 dark:bg-carbon-700 dark:peer-checked:bg-gold-500 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
    </label>
    {confirming && <ModalViewport className="fixed inset-0 z-[110] flex items-center justify-center bg-carbon-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby={`user-status-title-${user.username}`} className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-carbon-700 dark:bg-carbon-900">
        <h3 id={`user-status-title-${user.username}`} className="text-lg font-semibold text-ink dark:text-white">{actionLabel} usuario</h3>
        <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">
          {nextActive
            ? <>¿Confirmas que deseas activar a <span className="font-medium text-ink dark:text-white">{user.name}</span>? Podrá iniciar sesión en el sistema.</>
            : <>¿Confirmas que deseas desactivar a <span className="font-medium text-ink dark:text-white">{user.name}</span>? No podrá acceder al sistema hasta que se reactive su cuenta.</>}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>Cancelar</button>
          <form action={toggleUser.bind(null, user.username, nextActive)} onSubmit={() => setConfirming(false)}>
            <button type="submit" className="btn">Confirmar {actionLabel.toLowerCase()}</button>
          </form>
        </div>
      </section>
    </ModalViewport>}
  </>;
}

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
  const formatLastLogin = (value?: string) => value
    ? new Intl.DateTimeFormat("es-BO", { timeZone: "America/La_Paz", dateStyle: "short", timeStyle: "short" }).format(new Date(value))
    : "Nunca";

  return <div className="min-w-0">
    <div className="flex min-w-0 flex-wrap flex-col gap-3 border-b border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-end sm:justify-between sm:px-6">
      <div>
        <h2 id="user-directory-title" className="text-sm font-semibold text-ink dark:text-white">Usuarios del equipo</h2>
        <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{filtered.length} de {users.length} cuentas</p>
      </div>
      <div className="flex min-w-0 flex-wrap flex-col gap-2 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="user-search">Buscar usuarios</label>
        <input id="user-search" type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Buscar por nombre, usuario, oficina o rol" className="input w-full sm:w-80" />
        <label className="flex items-center gap-2 text-xs text-ink-mute dark:text-carbon-400">Mostrar
          <CorporateSelect id="user-page-size" ariaLabel="Cantidad de usuarios por página" value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setPage(1); }} options={[10, 20, 50, 100].map((size) => ({ value: String(size), label: String(size) }))} containerClassName="w-24" triggerClassName="min-h-10" />
        </label>
      </div>
    </div>
    <div role="region" aria-labelledby="user-directory-title" tabIndex={0} className="relative w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold-600">
      <table className="w-full min-w-[1250px]">
        <thead className="border-b border-stone-200 bg-stone-50/70 dark:border-carbon-800 dark:bg-carbon-950/50">
          <tr><th className="th">Nombre</th><th className="th">Usuario</th>{platformAdmin && <th className="th">Oficina</th>}<th className="th">Rol</th><th className="th">Estado</th><th className="th">Último acceso</th><th className="th">Accesos</th><th className="th">Nueva contraseña</th><th className="th">Edición</th><th className="th">Acción</th></tr>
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
              <td className="td whitespace-nowrap text-xs tabular-nums">{user.lastLoginAt ? <time dateTime={user.lastLoginAt}>{formatLastLogin(user.lastLoginAt)}</time> : <span className="text-ink-mute dark:text-carbon-500">Nunca</span>}</td>
              <td className="td tabular-nums">{user.loginCount ?? 0}</td>
              <td className="td">{restrictedUser ? <span className="text-xs text-ink-mute dark:text-carbon-500">{protectedUser ? "Cuenta protegida" : "Solo administrador"}</span> : <PasswordResetForm username={user.username} />}</td>
              <td className="td">{restrictedUser ? <span className="text-xs text-ink-mute dark:text-carbon-500">{protectedUser ? "Cuenta de plataforma" : "Solo administrador"}</span> : <UserEditForm
                user={{ username: user.username, name: user.name, role: user.role, officeId: user.officeId }}
                offices={editOffices}
                allowOfficeSelection={platformAdmin}
                allowAdminRole={canManageRoles}
                isCurrentUser={user.username.toLowerCase() === currentUsername.toLowerCase()}
              />}</td>
              <td className="td">{!restrictedUser && user.username.toLowerCase() !== currentUsername.toLowerCase() && <UserStatusToggle user={user} />}</td>
            </tr>;
          })}
          {visibleUsers.length === 0 && <tr><td colSpan={platformAdmin ? 10 : 9} className="px-5 py-10 text-center text-sm text-ink-mute dark:text-carbon-400">No se encontraron usuarios con esa búsqueda.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="flex flex-col gap-3 border-t border-stone-100 px-5 py-4 dark:border-carbon-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <p className="text-xs text-ink-mute dark:text-carbon-400">{filtered.length === 0 ? "0 usuarios" : `Mostrando ${(visiblePage - 1) * pageSize + 1}–${Math.min(visiblePage * pageSize, filtered.length)} de ${filtered.length}`}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost" disabled={visiblePage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Anterior</button>
        <span aria-live="polite" className="min-w-24 text-center text-xs text-ink-mute dark:text-carbon-400">Página {visiblePage} de {pageCount}</span>
        <button type="button" className="btn-ghost" disabled={visiblePage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Siguiente</button>
      </div>
    </div>
  </div>;
}
