import { requireSession, withSessionTenant } from "@/lib/auth";
import { getUser } from "@/lib/users";
import { AdvisorProfileForm } from "@/components/advisor-profile-form";
import { getContractFormOptions } from "@/lib/contract-form-options";
import { ChangePasswordForm } from "@/components/change-password-form";
import { formatBoliviaDateTime } from "@/lib/format-date-time";
import { SESSION_IDLE_TIMEOUT_MINUTES } from "@/lib/session-timeout";
import { getOffice } from "@/lib/offices";
import { getClosureSettings } from "@/lib/closure-settings";

export default async function PerfilPage() {
  const session = await requireSession(["asesor", "admin", "administrativo", "legal"]);
  return withSessionTenant(session, async () => {
  const office = session.officeId ? await getOffice(session.officeId) : null;
  const [user, formOptions, closureSettings] = await Promise.all([
    getUser(session.username),
    getContractFormOptions(),
    session.role === "asesor" && office?.closuresEnabled ? getClosureSettings() : Promise.resolve(null),
  ]);
  const assignedCategory = closureSettings?.categories.find((category) => category.id === user?.closureCategoryId);
  const assignedTeam = closureSettings?.groups.find((group) => group.id === user?.closureTeamId && group.type === "TEAM");
  const assignedTriple21Group = closureSettings?.groups.find((group) => group.id === user?.closureTriple21GroupId && group.type === "TRIPLE_21");
  const closureAssignment = closureSettings ? {
    category: assignedCategory ? `${assignedCategory.name}${assignedCategory.active ? "" : " (inactiva)"}` : "Sin categoría asignada",
    team: assignedTeam ? `${assignedTeam.name}${assignedTeam.active ? "" : " (inactivo)"}` : "No pertenece a un Team",
    triple21: assignedTriple21Group ? `${assignedTriple21Group.name}${assignedTriple21Group.active ? "" : " (inactivo)"}` : "No pertenece a un equipo Triple 21",
  } : null;
  return (
    <div className="mx-auto w-full max-w-none space-y-5">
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
      {closureAssignment && <section className="panel p-5 sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-ink dark:text-white">Mi información de cierres</h2>
          <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Asignaciones registradas por la administración de tu oficina.</p>
        </div>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[["Categoría", closureAssignment.category], ["Team", closureAssignment.team], ["Equipo Triple 21", closureAssignment.triple21]].map(([label, value]) => <div key={label} className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 dark:border-carbon-700 dark:bg-carbon-800/60">
            <dt className="text-xs text-ink-mute dark:text-carbon-400">{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold text-ink dark:text-carbon-100">{value}</dd>
          </div>)}
        </dl>
      </section>}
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
