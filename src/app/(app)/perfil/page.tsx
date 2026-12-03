import { requireSession, withSessionTenant } from "@/lib/auth";
import { getUser } from "@/lib/users";
import { AdvisorProfileForm } from "@/components/advisor-profile-form";
import { getContractFormOptions } from "@/lib/contract-form-options";

export default async function PerfilPage() {
  const session = await requireSession(["asesor", "admin", "administrativo"]);
  return withSessionTenant(session, async () => {
  const user = await getUser(session.username);
  const formOptions = await getContractFormOptions();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <h2 className="text-lg font-semibold text-ink dark:text-white">Mi perfil personal</h2>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">
          Completa tus datos y carga tu foto para incorporarlos automáticamente cuando registres contratos.
        </p>
      </header>
      <AdvisorProfileForm profile={user?.advisorProfile} identityCities={formOptions.identityCities} profileRoleLabel={session.role === "asesor" ? "Asesor" : session.role === "admin" ? "Administrador" : "Administrativo"} />
    </div>
  );
  });
}
