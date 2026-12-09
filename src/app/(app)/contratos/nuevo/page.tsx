import { requireSession, withSessionTenant } from "@/lib/auth";
import { getUser } from "@/lib/users";
import { canChooseContractCurrency, getAdvisorCurrencyChangeAllowed, getContractCurrencies, getCurrencyCatalog } from "@/lib/contract-currencies";
import { getContractFormOptions } from "@/lib/contract-form-options";
import { ContractForm } from "@/components/contract-form";
import { AdvisorProfileRequiredDialog } from "@/components/advisor-profile-required-dialog";
import { isAdvisorProfileComplete } from "@/lib/advisor-profile";
import { getEnabledContractTypes } from "@/lib/contract-availability";

export default async function NuevoContrato() {
  const session = await requireSession(["admin", "administrativo", "asesor"]);
  return withSessionTenant(session, async () => {
  const user = await getUser(session.username);
  if (session.role !== "legal" && !isAdvisorProfileComplete(user?.advisorProfile)) return <AdvisorProfileRequiredDialog />;
  const [currencyByType, currencyCatalog, advisorsCanChangeCurrency, formOptions, availableContractTypes] = await Promise.all([getContractCurrencies(), getCurrencyCatalog(), getAdvisorCurrencyChangeAllowed(), getContractFormOptions(), getEnabledContractTypes()]);
  return (
    <div className="mx-auto w-full max-w-none space-y-5">
      <ContractForm availableContractTypes={availableContractTypes} advisorProfile={user?.advisorProfile} profileSectionTitle={session.role === "asesor" ? "Datos del asesor" : "Datos de la persona responsable"} currencyByType={currencyByType} currencyCatalog={currencyCatalog} canChangeCurrency={canChooseContractCurrency(session.role, advisorsCanChangeCurrency)} formOptions={formOptions} canManageState={false} evidenceSessionId={crypto.randomUUID()} />
    </div>
  );
  });
}
