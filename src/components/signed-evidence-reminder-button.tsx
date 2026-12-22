"use client";

import { useActionState } from "react";
import { notifySignedEvidencePending } from "@/app/actions";
import { ContractActionIcon, contractActionClass } from "./contract-action-icon";

export function SignedEvidenceReminderButton({ id, officeId }: { id: string; officeId?: string }) {
  const [state, action, pending] = useActionState(notifySignedEvidencePending.bind(null, id, officeId), {});
  return (
    <form action={action}>
      <button type="submit" disabled={pending} className={contractActionClass} title="Notificar al asesor" aria-label={`Notificar al asesor del contrato ${id}`}>
        <ContractActionIcon name="notify" />
      </button>
      {state.ok && <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300">{state.ok}</p>}
      {state.error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{state.error}</p>}
    </form>
  );
}
