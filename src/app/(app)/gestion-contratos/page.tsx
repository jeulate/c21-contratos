import { ContractAvailabilitySettings } from "@/components/contract-availability-settings";
import { requireSession, withSessionTenant } from "@/lib/auth";
import { getEnabledContractTypeIds } from "@/lib/contract-availability";
import { TEMPLATE_CONTRACT_TYPES } from "@/lib/contract-types";

export default async function ContractManagementPage() {
  const session = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(session, async () => {
    const enabledIds = await getEnabledContractTypeIds();
    return <div className="space-y-5 sm:space-y-6">
      <header>
        <h2 className="text-lg font-semibold text-ink dark:text-white">Contratos habilitados</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-mute dark:text-carbon-400">Administra los modelos que estarán disponibles al crear contratos en tu oficina.</p>
      </header>
      <ContractAvailabilitySettings types={TEMPLATE_CONTRACT_TYPES} enabledIds={enabledIds} />
    </div>;
  });
}
