"use client";

import { ModalViewport } from "@/components/modal-viewport";
import { useRouter } from "next/navigation";
import Link from "next/link";

export function ContractSubmissionConfirmation({ contractId }: { contractId: string }) {
  const router = useRouter();

  function dismiss() {
    router.replace(`/contratos/${encodeURIComponent(contractId)}`, { scroll: false });
  }

  return (
    <ModalViewport className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <section role="dialog" aria-modal="true" aria-labelledby="contract-submission-title" className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-ink shadow-2xl dark:border-carbon-700 dark:bg-carbon-900 dark:text-white">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" aria-hidden="true">✓</span>
        <h2 id="contract-submission-title" className="mt-4 text-lg font-bold">Contrato enviado a revisión</h2>
        <p className="mt-2 text-sm text-ink-soft dark:text-carbon-200">El contrato quedó registrado. Puedes consultar el resumen y la vista previa en esta página, o ir a la lista de contratos creados.</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={dismiss} className="btn-ghost">Seguir revisando</button>
          <Link href="/contratos" className="btn">Ver contratos creados</Link>
        </div>
      </section>
    </ModalViewport>
  );
}
