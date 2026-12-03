"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import { changeOwnPassword, type FormState } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";

const passwordFields = [
  { name: "currentPassword", label: "Contraseña actual", autoComplete: "current-password" },
  { name: "newPassword", label: "Nueva contraseña", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirmar nueva contraseña", autoComplete: "new-password" },
] as const;

type PasswordFieldName = typeof passwordFields[number]["name"];

function EyeIcon({ visible }: { visible: boolean }) {
  return visible
    ? <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 10s2.9-5.5 8.5-5.5 8.5 5.5 8.5 5.5-2.9 5.5-8.5 5.5S1.5 10 1.5 10Z" /><circle cx="10" cy="10" r="2.2" /></svg>
    : <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="m3 3 14 14M8.6 8.7a2 2 0 0 0 2.7 2.7" /><path d="M6.8 5.2A8.8 8.8 0 0 1 10 4.5c5.6 0 8.5 5.5 8.5 5.5a13 13 0 0 1-3 3.6M4.4 6.4C2.5 7.8 1.5 10 1.5 10s2.9 5.5 8.5 5.5c.9 0 1.7-.2 2.4-.5" /></svg>;
}

export function ChangePasswordForm() {
  const [state, action] = useFormState<FormState, FormData>(changeOwnPassword, {});
  const [visible, setVisible] = useState<Record<PasswordFieldName, boolean>>({ currentPassword: false, newPassword: false, confirmPassword: false });
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      setVisible({ currentPassword: false, newPassword: false, confirmPassword: false });
    }
  }, [state.ok, state.revision]);

  return <section className="panel p-5 sm:p-6">
    <div className="mb-5">
      <h2 className="text-base font-semibold text-ink dark:text-white">Cambiar contraseña</h2>
      <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Confirma tu contraseña actual para guardar una nueva.</p>
    </div>
    <form ref={formRef} action={action} className="grid gap-4 sm:grid-cols-2">
      {passwordFields.map((field) => {
        const isNewPassword = field.name !== "currentPassword";
        return <div key={field.name} className={field.name === "confirmPassword" ? "sm:col-span-2" : ""}>
          <label className="label" htmlFor={field.name}>{field.label}</label>
          <div className="relative">
            <input id={field.name} name={field.name} type={visible[field.name] ? "text" : "password"} className="input pr-12" autoComplete={field.autoComplete} minLength={isNewPassword ? 8 : undefined} maxLength={isNewPassword ? 128 : undefined} required />
            <button type="button" className="absolute inset-y-0 right-1 inline-flex w-9 items-center justify-center rounded-lg text-ink-mute transition hover:bg-stone-100 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:bg-carbon-800 dark:hover:text-white" onClick={() => setVisible((current) => ({ ...current, [field.name]: !current[field.name] }))} aria-label={visible[field.name] ? `Ocultar ${field.label.toLowerCase()}` : `Mostrar ${field.label.toLowerCase()}`} aria-pressed={visible[field.name]}>
              <EyeIcon visible={visible[field.name]} />
            </button>
          </div>
        </div>;
      })}
      {state.error && <p role="alert" className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{state.error}</p>}
      {state.ok && <p role="status" className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">{state.ok}</p>}
      <div className="sm:col-span-2"><SubmitButton className="w-full sm:w-auto">Actualizar contraseña</SubmitButton></div>
    </form>
  </section>;
}
