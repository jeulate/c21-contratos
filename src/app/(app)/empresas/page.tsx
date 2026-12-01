import { requirePlatformAdmin } from "@/lib/auth";
import { listOffices } from "@/lib/offices";
import { OfficeManagement } from "@/components/office-management";

export default async function OfficesPage() {
  await requirePlatformAdmin();
  const offices = await listOffices();
  return <div className="space-y-5">
    <section><p className="text-sm leading-6 text-ink-mute dark:text-carbon-400">Crea espacios de trabajo independientes y administra el acceso según el estado de cada suscripción. Las oficinas no comparten contratos, plantillas ni configuración.</p></section>
    <OfficeManagement offices={offices} />
  </div>;
}
