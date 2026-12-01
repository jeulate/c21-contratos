"use client";
import { useFormState } from "react-dom";
import { createUserAction } from "@/app/actions";
import { CorporateSelect } from "@/components/corporate-select";
import { SubmitButton } from "./submit-button";
import type { Office } from "@/lib/offices";

export function UserCreateForm({ offices, allowOfficeSelection, allowAdminRole = true }: { offices?: Office[]; allowOfficeSelection?: boolean; allowAdminRole?: boolean }) {
  const [state, action] = useFormState(createUserAction, {});
  return (
    <form action={action} className="panel grid gap-4 p-5 sm:grid-cols-2">
      <div><label className="label" htmlFor="name">Nombre completo</label><input id="name" name="name" className="input" required /></div>
      <div><label className="label" htmlFor="username">Usuario</label><input id="username" name="username" className="input" autoComplete="off" required /></div>
      <div>
        <label className="label" htmlFor="role">Rol</label>
        <CorporateSelect id="role" name="role" defaultValue="asesor" options={[
          { value: "asesor", label: "Asesor" },
          { value: "legal", label: "Legal" },
          { value: "administrativo", label: "Administrativo" },
          ...(allowAdminRole ? [{ value: "admin", label: "Administrador" }] : []),
        ]} required />
      </div>
      {allowOfficeSelection && <div><label className="label" htmlFor="officeId">Oficina</label><CorporateSelect id="officeId" name="officeId" required placeholder="Selecciona una oficina" options={offices?.filter((office) => office.status === "active").map((office) => ({ value: office.id, label: office.name })) ?? []} /> </div>}
      <div><label className="label" htmlFor="password">Contraseña inicial</label><input id="password" name="password" type="password" minLength={8} className="input" autoComplete="new-password" required /></div>
      <div className="sm:col-span-2 flex items-center gap-4">
        <SubmitButton>Crear usuario</SubmitButton>
        {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm text-emerald-700">{state.ok}</p>}
      </div>
    </form>
  );
}
