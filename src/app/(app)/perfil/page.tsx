import { requireSession, withSessionTenant } from "@/lib/auth";
import { getUser } from "@/lib/users";
import { AdvisorProfileForm } from "@/components/advisor-profile-form";
import { getContractFormOptions } from "@/lib/contract-form-options";
import { ChangePasswordForm } from "@/components/change-password-form";
import { formatBoliviaDateTime } from "@/lib/format-date-time";
import { SESSION_IDLE_TIMEOUT_MINUTES } from "@/lib/session-timeout";

export default async function PerfilPage() {
  const session = await requireSession(["asesor", "admin", "administrativo", "legal"]);
  return withSessionTenant(session, async () => {
  const user = await getUser(session.username);
  const formOptions = await getContractFormOptions();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <h2 className="text-lg font-semibold text-ink dark:text-white">Mi perfil personal</h2>
        <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">
          {session.role === "legal" ? "Mantén actualizados tus datos personales y de contacto." : "Completa tus datos y carga tu foto para incorporarlos automáticamente cuando registres contratos."}
        </p>
      </header>
      <AdvisorProfileForm
        profile={user?.advisorProfile}
        identityCities={formOptions.identityCities}
        profileRoleLabel={session.role === "asesor" ? "Asesor" : session.role === "admin" ? "Administrador" : session.role === "legal" ? "Legal" : "Administrativo"}
        profileDescription={session.role === "legal" ? "Actualiza tus datos personales y de contacto vinculados a tu cuenta." : undefined}
      />
      <>
        <section className="panel p-5 sm:p-6">
          <h2 className="text-base font-semibold text-ink dark:text-white">Actividad de acceso</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs text-ink-mute dark:text-carbon-400">Último inicio de sesión</dt><dd className="mt-1 text-sm font-medium text-ink dark:text-white">{user?.lastLoginAt ? formatBoliviaDateTime(user.lastLoginAt) : "Sin registros"}</dd></div>
            <div><dt className="text-xs text-ink-mute dark:text-carbon-400">Inicios de sesión registrados</dt><dd className="mt-1 text-sm font-medium tabular-nums text-ink dark:text-white">{user?.loginCount ?? 0}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-ink-mute dark:text-carbon-400">La sesión se cerrará automáticamente después de {SESSION_IDLE_TIMEOUT_MINUTES} minutos sin actividad.</p>
        </section>
        <ChangePasswordForm />
      </>
    </div>
  );
  });
}
