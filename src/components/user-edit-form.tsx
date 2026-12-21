"use client";

import { ModalViewport } from "@/components/modal-viewport";
import { useFormState } from "react-dom";
import { useEffect, useState } from "react";
import { updateUserAction } from "@/app/actions";
import { CorporateSelect } from "@/components/corporate-select";

type EditableOffice = { id: string; name: string; status: "active" | "inactive" };
type EditableUser = { username: string; name: string; role: "admin" | "administrativo" | "legal" | "asesor"; officeId?: string };

const roleLabels = {
  admin: "Administrador",
  administrativo: "Administrativo",
  legal: "Legal",
  asesor: "Asesor",
} as const;

export function UserEditForm({
  user,
  offices = [],
  allowOfficeSelection = false,
  allowAdminRole = true,
  isCurrentUser = false,
  protectedUser = false,
}: {
  user: EditableUser;
  offices?: EditableOffice[];
  allowOfficeSelection?: boolean;
  allowAdminRole?: boolean;
  isCurrentUser?: boolean;
  protectedUser?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<{ name: string; role: EditableUser["role"]; officeId: string } | null>(null);
  const [state, action] = useFormState(updateUserAction.bind(null, user.username), {});

  useEffect(() => {
    if (state.ok) {
      setEditing(false);
      setConfirming(false);
    }
  }, [state.ok]);

  if (protectedUser) return <span className="text-xs text-ink-mute dark:text-carbon-500">Cuenta de plataforma</span>;

  return <div className="min-w-32">
    <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-mute transition hover:bg-stone-100 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" onClick={() => setEditing(true)} aria-expanded={editing} aria-label={`Editar usuario ${user.username}`} title={`Editar ${user.username}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M11.5 4.5 15.5 8.5M3.5 16.5l3.7-.8L16 6.9a2.1 2.1 0 0 0-3-3L4.2 12.7l-.7 3.8Z" /></svg>
    </button>
    {editing && <ModalViewport className="fixed inset-0 z-[100] flex items-center justify-center bg-carbon-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby={`edit-title-${user.username}`} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-carbon-700 dark:bg-carbon-900 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div><h2 id={`edit-title-${user.username}`} className="text-lg font-semibold text-ink dark:text-white">Editar usuario</h2><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{user.username}</p></div>
        <button type="button" className="btn-ghost" onClick={() => setEditing(false)}>Cerrar</button>
      </div>
      <form action={action} id={`edit-user-${user.username}`} className="grid gap-3" onSubmit={(event) => {
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.name === "confirmed") {
          setConfirming(false);
          return;
        }
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setPending({ name: String(data.get("name") ?? ""), role: String(data.get("role") ?? user.role) as EditableUser["role"], officeId: String(data.get("officeId") ?? user.officeId ?? "") });
        setConfirming(true);
      }}>
      <p className="text-xs text-ink-mute dark:text-carbon-400">Puedes actualizar el nombre, rol y oficina. El usuario de acceso se conserva.</p>
      <div>
        <label className="label" htmlFor={`edit-name-${user.username}`}>Nombre completo</label>
        <input id={`edit-name-${user.username}`} name="name" className="input" defaultValue={user.name} maxLength={100} required />
      </div>
      <div>
        <label className="label" htmlFor={`edit-role-${user.username}`}>Rol</label>
        <CorporateSelect id={`edit-role-${user.username}`} name="role" defaultValue={user.role} disabled={isCurrentUser} options={Object.entries(roleLabels).filter(([value]) => value !== "admin" || allowAdminRole || user.role === "admin").map(([value, label]) => ({ value, label }))} />
        {isCurrentUser && <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Tu propio rol no se puede cambiar.</p>}
      </div>
      {allowOfficeSelection && <div>
        <label className="label" htmlFor={`edit-office-${user.username}`}>Oficina</label>
        <CorporateSelect id={`edit-office-${user.username}`} name="officeId" defaultValue={user.officeId ?? ""} required placeholder="Selecciona una oficina" options={offices.map((office) => ({ value: office.id, label: `${office.name}${office.status === "inactive" ? " · Inactiva" : ""}` }))} />
      </div>}
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
      <div className="mt-2 flex justify-end gap-2"><button className="btn-ghost" type="button" onClick={() => setEditing(false)}>Cancelar</button><button className="btn" type="submit">Revisar cambios</button></div>
      {confirming && pending && <ModalViewport className="fixed inset-0 z-[110] flex items-center justify-center bg-carbon-950/70 p-4">
        <section role="alertdialog" aria-modal="true" aria-labelledby={`confirm-title-${user.username}`} className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl dark:border-carbon-700 dark:bg-carbon-900">
          <h3 id={`confirm-title-${user.username}`} className="text-lg font-semibold text-ink dark:text-white">Confirmar cambios</h3>
          <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">Confirma la actualización de esta cuenta. El cambio de oficina determinará el espacio de trabajo y los datos nuevos a los que tendrá acceso. Los contratos y respaldos históricos no se trasladan entre oficinas.</p>
          <dl className="mt-4 space-y-2 rounded-xl bg-stone-50 p-3 text-sm dark:bg-carbon-950">
            <div><dt className="text-xs text-ink-mute dark:text-carbon-500">Nombre</dt><dd className="font-medium">{pending.name}</dd></div>
            <div><dt className="text-xs text-ink-mute dark:text-carbon-500">Rol</dt><dd className="font-medium">{roleLabels[pending.role]}</dd></div>
            {allowOfficeSelection && <div><dt className="text-xs text-ink-mute dark:text-carbon-500">Oficina</dt><dd className="font-medium">{offices.find((office) => office.id === pending.officeId)?.name ?? "Oficina seleccionada"}</dd></div>}
          </dl>
          <div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setConfirming(false)}>Volver a editar</button><button type="submit" form={`edit-user-${user.username}`} name="confirmed" value="yes" className="btn">Confirmar y guardar</button></div>
        </section>
      </ModalViewport>}
      </form>
      </section>
    </ModalViewport>}
  </div>;
}
