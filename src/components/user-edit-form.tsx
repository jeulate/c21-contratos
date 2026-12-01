"use client";

import { useFormState } from "react-dom";
import { useState } from "react";
import { updateUserAction } from "@/app/actions";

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
  isCurrentUser = false,
  protectedUser = false,
}: {
  user: EditableUser;
  offices?: EditableOffice[];
  allowOfficeSelection?: boolean;
  isCurrentUser?: boolean;
  protectedUser?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useFormState(updateUserAction.bind(null, user.username), {});

  if (protectedUser) return <span className="text-xs text-ink-mute dark:text-carbon-500">Cuenta de plataforma</span>;

  return <div className="min-w-32">
    <button type="button" className="btn-ghost" onClick={() => setEditing((value) => !value)} aria-expanded={editing}>
      {editing ? "Cerrar edición" : "Editar"}
    </button>
    {editing && <form action={action} className="mt-3 grid min-w-64 gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-lg dark:border-carbon-700 dark:bg-carbon-900">
      <p className="text-xs text-ink-mute dark:text-carbon-400">Puedes actualizar el nombre, rol y oficina. El usuario de acceso se conserva.</p>
      <div>
        <label className="label" htmlFor={`edit-name-${user.username}`}>Nombre completo</label>
        <input id={`edit-name-${user.username}`} name="name" className="input" defaultValue={user.name} maxLength={100} required />
      </div>
      <div>
        <label className="label" htmlFor={`edit-role-${user.username}`}>Rol</label>
        <select id={`edit-role-${user.username}`} name="role" className="input" defaultValue={user.role} disabled={isCurrentUser}>
          {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {isCurrentUser && <input type="hidden" name="role" value={user.role} />}
        {isCurrentUser && <p className="mt-1 text-xs text-ink-mute dark:text-carbon-400">Tu propio rol no se puede cambiar.</p>}
      </div>
      {allowOfficeSelection && <div>
        <label className="label" htmlFor={`edit-office-${user.username}`}>Oficina</label>
        <select id={`edit-office-${user.username}`} name="officeId" className="input" defaultValue={user.officeId ?? ""} required>
          <option value="" disabled>Selecciona una oficina</option>
          {offices.map((office) => <option value={office.id} key={office.id}>{office.name}{office.status === "inactive" ? " · Inactiva" : ""}</option>)}
        </select>
      </div>}
      {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}
      <button className="btn" type="submit">Guardar cambios</button>
    </form>}
  </div>;
}
