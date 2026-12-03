"use client";
import { useState } from "react";
import { useFormState } from "react-dom";
import { createUserAction } from "@/app/actions";
import { CorporateSelect } from "@/components/corporate-select";
import { SubmitButton } from "./submit-button";
import type { Office } from "@/lib/offices";

export function UserCreateForm({ offices, allowOfficeSelection, allowAdminRole = true }: { offices?: Office[]; allowOfficeSelection?: boolean; allowAdminRole?: boolean }) {
  const [state, action] = useFormState(createUserAction, {});
  const [showPassword, setShowPassword] = useState(false);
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
      <div>
        <label className="label" htmlFor="password">Contraseña inicial</label>
        <div className="relative">
          <input id="password" name="password" type={showPassword ? "text" : "password"} minLength={8} className="input pr-12" autoComplete="new-password" required />
          <button type="button" className="absolute inset-y-0 right-2 inline-flex w-9 items-center justify-center rounded-lg text-ink-mute transition hover:bg-stone-100 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
            {showPassword
              ? <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m3 3 14 14M8.6 8.7a2 2 0 0 0 2.7 2.7" /><path d="M6.8 5.2A8.8 8.8 0 0 1 10 4.5c5.6 0 8.5 5.5 8.5 5.5a13 13 0 0 1-3 3.6M4.4 6.4C2.5 7.8 1.5 10 1.5 10s2.9 5.5 8.5 5.5c.9 0 1.7-.2 2.4-.5" /></svg>
              : <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 10s2.9-5.5 8.5-5.5 8.5 5.5 8.5 5.5-2.9 5.5-8.5 5.5S1.5 10 1.5 10Z" /><circle cx="10" cy="10" r="2.2" /></svg>}
          </button>
        </div>
      </div>
      <div className="sm:col-span-2 flex items-center gap-4">
        <SubmitButton>Crear usuario</SubmitButton>
        {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm text-emerald-700">{state.ok}</p>}
      </div>
    </form>
  );
}
