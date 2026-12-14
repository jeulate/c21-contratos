import { SiteSeoSettingsForm } from "@/components/site-seo-settings-form";
import { requirePlatformAdmin } from "@/lib/auth";
import { getSiteSeoSettings } from "@/lib/site-seo";

export const dynamic = "force-dynamic";

export default async function SiteSeoPage() {
  await requirePlatformAdmin();
  const settings = await getSiteSeoSettings();

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-700 dark:text-gold-300">Administración global</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white sm:text-3xl">SEO del sitio</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-mute dark:text-carbon-400">Configura el título, la descripción y la imagen que aparecen en buscadores y vistas previas al compartir Bumlex.</p>
      </header>
      <SiteSeoSettingsForm initialSettings={settings} />
    </div>
  );
}
