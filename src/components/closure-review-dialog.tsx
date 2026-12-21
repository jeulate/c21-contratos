"use client";

import { useEffect, useRef } from "react";

export type ClosureReviewAction = "observado" | "verificado" | "rechazado" | "anulado";

const actions = {
  observado: {
    title: "Observar cierre",
    description: "El asesor recibirá tus indicaciones y podrá corregir el cierre para reenviarlo.",
    button: "Confirmar observación",
    color: "bg-amber-600 text-white hover:bg-amber-700",
    accent: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  },
  verificado: {
    title: "Aprobar cierre",
    description: "Confirma que revisaste los datos y comprobantes de esta declaración.",
    button: "Confirmar aprobación",
    color: "bg-emerald-700 text-white hover:bg-emerald-800",
    accent: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  rechazado: {
    title: "Rechazar cierre",
    description: "El asesor no podrá editar ni reenviar este cierre. Indica el motivo.",
    button: "Confirmar rechazo",
    color: "bg-rose-700 text-white hover:bg-rose-800",
    accent: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  },
  anulado: {
    title: "Anular cierre",
    description: "El asesor no podrá editar ni reenviar este cierre. Indica el motivo.",
    button: "Confirmar anulación",
    color: "bg-red-700 text-white hover:bg-red-800",
    accent: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  },
} satisfies Record<ClosureReviewAction, { title: string; description: string; button: string; color: string; accent: string }>;

export function ClosureReviewDialog({ action, reference, reason, onReasonChange, replacement, onReplacementChange, pending, error, onClose, onConfirm }: {
  action: ClosureReviewAction;
  reference: string;
  reason: string;
  onReasonChange: (value: string) => void;
  replacement: boolean;
  onReplacementChange: (value: boolean) => void;
  pending: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const content = actions[action];
  const needsReason = action !== "verificado";

  return <dialog ref={dialog} aria-labelledby="closure-review-title" aria-describedby="closure-review-description"
    onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }}
    className="modal-native m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-ink shadow-2xl backdrop:bg-black/60 dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-100">
    <form onSubmit={(event) => { event.preventDefault(); if (!pending && (!needsReason || reason.trim())) onConfirm(); }}>
      <div className="p-6">
        <div className={`mb-4 inline-flex rounded-xl px-3 py-1.5 text-xs font-semibold ${content.accent}`}>Revisión administrativa</div>
        <h2 id="closure-review-title" className="text-xl font-semibold">{content.title}</h2>
        <p id="closure-review-description" className="mt-2 text-sm text-ink-mute dark:text-carbon-400">{content.description}</p>
        <p className="mt-4 rounded-lg bg-stone-100 px-3 py-2 text-sm font-medium dark:bg-carbon-800">Cierre · {reference}</p>
        {needsReason && <label className="mt-4 block"><span className="label">Motivo para el asesor · obligatorio</span>
          <textarea className="input min-h-24 w-full" maxLength={500} required value={reason} onChange={(event) => onReasonChange(event.target.value)} placeholder="Describe el motivo o las correcciones necesarias."/>
        </label>}
        {action === "observado" && <label className="mt-3 flex items-start gap-3 rounded-lg border border-stone-200 p-3 text-sm dark:border-carbon-700">
          <input type="checkbox" checked={replacement} onChange={(event) => onReplacementChange(event.target.checked)} className="mt-1 accent-gold-600"/>
          <span><span className="block font-semibold">Solicitar nuevas fotos de comprobantes</span><span className="mt-1 block text-xs text-ink-mute dark:text-carbon-400">El asesor deberá adjuntarlas al reenviar.</span></span>
        </label>}
        {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{error}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 px-6 py-4 dark:border-carbon-700">
        <button type="button" className="btn-ghost" disabled={pending} onClick={onClose}>Cancelar</button>
        <button type="submit" disabled={pending || (needsReason && !reason.trim())} className={`rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${content.color}`}>{pending ? "Guardando…" : content.button}</button>
      </div>
    </form>
  </dialog>;
}
