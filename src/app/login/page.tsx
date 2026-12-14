"use client";

import { useFormState } from "react-dom";
import { login } from "../actions";
import { SubmitButton } from "@/components/submit-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { useState } from "react";

export default function LoginPage() {
  const [state, action] = useFormState(login, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="relative grid min-h-screen bg-white dark:bg-carbon-950 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6 lg:right-8 lg:top-8"><ThemeToggle /></div>

      <section className="relative hidden min-h-screen overflow-hidden bg-[#f4f0e7] p-12 dark:bg-carbon-900 lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="absolute -right-40 -top-32 h-[34rem] w-[34rem] rounded-full border border-gold-500/20" />
        <div className="absolute -right-20 -top-12 h-[26rem] w-[26rem] rounded-full border border-gold-500/20" />
        <div className="absolute bottom-[-14rem] left-[-8rem] h-[34rem] w-[34rem] rounded-full bg-gold-500/10 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gold-500 text-sm font-bold text-white shadow-lg shadow-gold-700/15">B</span>
          <div><p className="text-sm font-semibold text-ink dark:text-white">Bumlex</p><p className="text-xs text-ink-mute dark:text-carbon-400">Gestión corporativa</p></div>
        </div>
        <div className="relative max-w-xl pb-10">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-gold-700 dark:text-gold-300">Espacio de trabajo</p>
          <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight text-ink dark:text-white xl:text-5xl">Gestión corporativa</h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-ink-soft dark:text-carbon-300">Administra contratos, acompaña cada etapa y mantén la información del equipo organizada desde un solo panel.</p>
          <div className="mt-10 flex items-center gap-3 text-sm text-ink-mute dark:text-carbon-400"><span className="h-px w-10 bg-gold-600" /> Plataforma interna de gestión</div>
        </div>
        <div className="relative flex flex-wrap items-center gap-3 text-xs text-ink-mute dark:text-carbon-500"><span>Desarrollado por el Ing. Juan Antonio Eulate</span><a href="https://www.linkedin.com/in/jaeulate/" target="_blank" rel="noopener noreferrer" aria-label="Perfil de LinkedIn de Juan Antonio Eulate" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ink-mute transition hover:bg-gold-500/10 hover:text-gold-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:text-gold-300"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.78C.8 0 0 .77 0 1.72v20.56C0 23.23.8 24 1.78 24h20.44c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z"/></svg></a></div>
      </section>

      <section className="flex min-h-screen items-center justify-center px-5 py-24 sm:px-10 lg:px-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:mb-10">
            <div className="mb-6 flex items-center gap-3 lg:hidden"><span className="grid h-11 w-11 place-items-center rounded-xl bg-gold-500 text-xs font-bold text-white">B</span><div><p className="text-sm font-semibold text-ink dark:text-white">Bumlex</p><p className="text-xs text-ink-mute dark:text-carbon-400">Gestión corporativa</p></div></div>
            <p className="text-sm font-medium text-gold-700 dark:text-gold-300">Bienvenido</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink dark:text-white">Ingresa a tu cuenta</h2>
            <p className="mt-2 text-sm leading-6 text-ink-mute dark:text-carbon-400">Usa tus credenciales asignadas para acceder al sistema.</p>
          </div>

          <form action={action} className="space-y-5">
            <div>
              <label className="label" htmlFor="username">Usuario</label>
              <input id="username" name="username" className="input h-12" autoComplete="username" required />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between"><label className="label mb-0" htmlFor="password">Contraseña</label></div>
              <div className="relative">
                <input id="password" name="password" type={showPassword ? "text" : "password"} className="input h-12 pr-12" autoComplete="current-password" required />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-0 z-10 flex w-12 items-center justify-center rounded-r-xl text-ink-mute transition hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-600 dark:text-carbon-400 dark:hover:text-white"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={showPassword}
                  aria-controls="password"
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c5 0 8.5 4.1 9.5 6.5a11.7 11.7 0 0 1-3.1 4.2M6.2 6.2A12.2 12.2 0 0 0 2.5 11.5C3.5 14 7 18 12 18a9.8 9.8 0 0 0 3-.5" /></svg>
                  )}
                </button>
              </div>
            </div>
            {state.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{state.error}</p>}
            <SubmitButton className="h-12 w-full">Ingresar al sistema</SubmitButton>
          </form>
          <p className="mt-8 text-center text-xs text-ink-mute dark:text-carbon-500">Acceso privado para equipos de trabajo.</p>
          <div className="mt-5 flex flex-col items-center gap-1 text-center text-xs text-ink-mute dark:text-carbon-500 lg:hidden"><span>Desarrollado por el Ing. Juan Antonio Eulate</span><a href="https://www.linkedin.com/in/jaeulate/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-gold-700 hover:bg-gold-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-600 dark:text-gold-300" aria-label="Perfil de LinkedIn de Juan Antonio Eulate"><span aria-hidden="true" className="grid h-4 w-4 place-items-center rounded-sm bg-current text-[10px] font-bold text-white dark:text-carbon-950">in</span><span>LinkedIn</span></a></div>
        </div>
      </section>
    </main>
  );
}
