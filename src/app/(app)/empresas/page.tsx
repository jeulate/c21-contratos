import { requirePlatformAdmin } from "@/lib/auth";
import { getLegalOfficeIds, isEligibleLegalAccount } from "@/lib/legal-office-access";
import { listAllUsers } from "@/lib/users";
import { LegalOfficeAssignment } from "@/components/legal-office-forms";
import { isOfficeAccessActive, listOffices } from "@/lib/offices";
import { OfficeManagement } from "@/components/office-management";

export default async function OfficesPage() {
  await requirePlatformAdmin();
  const [offices, users] = await Promise.all([listOffices(), listAllUsers()]);
  const officeOptions = offices.map((office) => ({ id: office.id, name: office.name, active: isOfficeAccessActive(office) }));
  const legalAccounts = await Promise.all(users.filter(isEligibleLegalAccount).map(async (user) => ({
    username: user.username,
    name: user.name,
    homeOfficeId: user.officeId ?? "",
    assigned: await getLegalOfficeIds(user),
  })));
  return <div className="space-y-5">
    <section><p className="text-sm leading-6 text-ink-mute dark:text-carbon-400">Crea espacios de trabajo independientes y administra el acceso según el estado de cada suscripción. Las oficinas no comparten contratos, plantillas ni configuración.</p></section>
    <OfficeManagement offices={offices} />
    <section className="panel space-y-3 p-4 sm:p-6">
      <h2 className="text-lg font-semibold">Acceso multioficina de Legal</h2>
      <p className="text-sm text-ink-mute dark:text-carbon-400">Selecciona las oficinas adicionales de cada cuenta. Deja todas las casillas vacías para retirar el acceso adicional.</p>
      {legalAccounts.length ? legalAccounts.map((account) => (
        <LegalOfficeAssignment key={account.username} {...account} offices={officeOptions} />
      )) : <p className="text-sm">Aún no hay cuentas de Legal.</p>}
    </section>
  </div>;
}
