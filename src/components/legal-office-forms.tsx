"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { changeLegalOffice, updateLegalOfficeAccess } from "@/app/actions";
import { SubmitButton } from "./submit-button";

type OfficeOption = { id: string; name: string };

function OfficeSwitchButtons({ onClose }: { onClose: () => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <button autoFocus type="button" className="btn-ghost rounded-lg px-3 py-2 text-sm" onClick={onClose} disabled={pending}>Cancelar</button>
      <SubmitButton>Cambiar oficina</SubmitButton>
    </div>
  );
}

function OfficeSwitchDialog({ current, target, onClose }: { current?: OfficeOption; target: OfficeOption; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [state, action] = useActionState(changeLegalOffice, {});
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby={titleId} aria-describedby={descriptionId}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 text-ink shadow-xl backdrop:bg-black/60 sm:p-6 dark:border-carbon-700 dark:bg-carbon-900 dark:text-white">
      <form action={action} className="space-y-4">
        <input type="hidden" name="officeId" value={target.id} />
        <h2 id={titleId} className="text-lg font-semibold">Confirmar cambio de oficina</h2>
        <p id={descriptionId} className="break-words text-sm text-ink-mute dark:text-carbon-300">
          Cambiarás de <strong>{current?.name}</strong> a <strong>{target.name}</strong>. El panel mostrará los datos de la oficina seleccionada.
        </p>
        {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
        <OfficeSwitchButtons onClose={() => dialog.current?.close()} />
      </form>
    </dialog>
  );
}

export function LegalOfficeSwitcher({ offices, activeOfficeId, children }: {
  offices: OfficeOption[];
  activeOfficeId: string;
  children: ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [target, setTarget] = useState<OfficeOption>();
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && menu.current && !menu.current.contains(event.target)) menu.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  return (
    <>
      <details ref={menu} className="relative" onKeyDown={(event) => {
        if (event.key === "Escape" && menu.current?.open) {
          menu.current.open = false;
          trigger.current?.focus();
        }
      }}>
        <summary ref={trigger} aria-label="Oficinas de mi cuenta" className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-1 py-1 hover:bg-stone-100 [&::-webkit-details-marker]:hidden dark:hover:bg-carbon-800">
          {children}
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 shrink-0">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-5rem)] rounded-xl border border-stone-200 bg-white p-2 shadow-lg dark:border-carbon-700 dark:bg-carbon-900">
          <p className="px-3 py-2 text-xs font-semibold text-ink-mute dark:text-carbon-300">Mis oficinas</p>
          <ul className="max-h-[min(55dvh,20rem)] space-y-1 overflow-y-auto">
            {offices.map((office) => (
              <li key={office.id}>
                {office.id === activeOfficeId ? (
                  <div aria-current="true" className="flex flex-wrap items-center gap-x-2 rounded-lg bg-gold-50 px-3 py-2 text-sm font-semibold text-gold-700 dark:bg-gold-500/10 dark:text-gold-300">
                    <span className="min-w-0 break-words">{office.name}</span><span className="text-xs">Activa</span>
                  </div>
                ) : (
                  <button type="button" onClick={() => {
                    if (menu.current) menu.current.open = false;
                    setTarget(office);
                  }} className="w-full break-words rounded-lg px-3 py-2 text-left text-sm hover:bg-stone-100 dark:hover:bg-carbon-800">
                    {office.name}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </details>
      {target && <OfficeSwitchDialog current={offices.find((office) => office.id === activeOfficeId)} target={target} onClose={() => {
        setTarget(undefined);
        trigger.current?.focus();
      }} />}
    </>
  );
}

export function LegalOfficeAssignment({ username, name, homeOfficeId, assigned, offices }: {
  username: string;
  name: string;
  homeOfficeId: string;
  assigned: string[];
  offices: (OfficeOption & { active: boolean })[];
}) {
  const [state, action] = useActionState(updateLegalOfficeAccess.bind(null, username), {});
  return (
    <details className="rounded-xl border border-stone-200 p-4 dark:border-carbon-700">
      <summary className="cursor-pointer break-words text-sm font-semibold">{name} · @{username}</summary>
      <p className="mt-2 text-sm text-ink-mute dark:text-carbon-400">
        Oficina principal: {offices.find((office) => office.id === homeOfficeId)?.name ?? homeOfficeId}
      </p>
      <form action={action} className="mt-3 space-y-3">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Oficinas adicionales</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {offices.filter((office) => office.id !== homeOfficeId).map((office) => (
              <label key={office.id} className="flex items-start gap-2 break-words text-sm">
                <input type="checkbox" name="officeIds" value={office.id} defaultChecked={assigned.includes(office.id)} className="mt-0.5 shrink-0 accent-gold-600" />
                <span className="min-w-0">{office.name}{office.active ? "" : " (inactiva)"}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <SubmitButton>Guardar oficinas</SubmitButton>
        {state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
        {state.ok && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{state.ok}</p>}
      </form>
    </details>
  );
}
