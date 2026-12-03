import { requireSession, withSessionTenant } from "@/lib/auth";
import { listAllUsers, listUsers } from "@/lib/users";
import { UserCreateForm } from "@/components/user-create-form";
import { listOffices } from "@/lib/offices";
import { UserManagementTable } from "@/components/user-management-table";

export default async function UsuariosPage() {
  const me = await requireSession(["admin", "administrativo"]);
  return withSessionTenant(me, async () => {
  const [users, offices] = await Promise.all([
    me.platformAdmin ? listAllUsers() : listUsers(),
    me.platformAdmin ? listOffices() : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-5 sm:space-y-6">
      <section className="space-y-4">
        <div className="mb-5">
          <h2 className="text-sm font-semibold text-ink dark:text-white">Crear usuario</h2>
          <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Asigna un nombre de usuario y un rol para el acceso al sistema.</p>
        </div>
      <UserCreateForm offices={offices} allowOfficeSelection={me.platformAdmin} allowAdminRole={me.role === "admin"} />
      </section>
      <section className="panel overflow-hidden">
        <UserManagementTable
          users={users.map(({ username, name, role, active, officeId, platformAdmin, lastLoginAt, loginCount }) => ({ username, name, role, active, officeId, platformAdmin, lastLoginAt, loginCount }))}
          offices={offices.map(({ id, name, status }) => ({ id, name, status }))}
          currentUsername={me.username}
          platformAdmin={Boolean(me.platformAdmin)}
          canManageRoles={me.role === "admin"}
        />
      </section>
    </div>
  );
  });
}
