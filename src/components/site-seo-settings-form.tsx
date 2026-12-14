"use client";

import { useEffect, useState, type FormEvent } from "react";

type Settings = { title: string; description: string; imageUrl: string | null; updatedAt: string | null };

export function SiteSeoSettingsForm({ initialSettings }: { initialSettings: Settings }) {
  const [title, setTitle] = useState(initialSettings.title);
  const [description, setDescription] = useState(initialSettings.description);
  const [imageUrl, setImageUrl] = useState(initialSettings.imageUrl);
  const [previewUrl, setPreviewUrl] = useState(initialSettings.imageUrl);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => () => {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function chooseImage(file?: File) {
    setError("");
    setMessage("");
    if (!file) {
      setPreviewUrl(imageUrl);
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/platform-admin/site-seo", { method: "POST", body: new FormData(event.currentTarget) });
      const result = await response.json() as { error?: string; settings?: Settings };
      if (!response.ok || !result.settings) throw new Error(result.error ?? "No se pudo guardar la configuración.");
      setTitle(result.settings.title);
      setDescription(result.settings.description);
      setImageUrl(result.settings.imageUrl);
      setPreviewUrl(result.settings.imageUrl);
      setMessage("Configuración SEO guardada.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo guardar la configuración.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel space-y-6 p-5 sm:p-7">
      <div>
        <label htmlFor="seo-title" className="label">Título SEO</label>
        <input id="seo-title" name="title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={70} required className="input" />
        <p className="mt-1 text-right text-xs text-ink-mute dark:text-carbon-400">{title.length}/70</p>
      </div>

      <div>
        <label htmlFor="seo-description" className="label">Descripción SEO</label>
        <textarea id="seo-description" name="description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={160} minLength={20} rows={4} required className="input min-h-28 resize-y py-3" />
        <p className="mt-1 text-right text-xs text-ink-mute dark:text-carbon-400">{description.length}/160</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)] lg:items-start">
        <div>
          <label htmlFor="seo-image" className="label">Imagen de portada y vista previa</label>
          <input id="seo-image" name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseImage(event.target.files?.[0])} className="input h-auto py-2 file:mr-4 file:rounded-lg file:border-0 file:bg-gold-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-gold-900 dark:file:bg-gold-500/15 dark:file:text-gold-200" />
          <p className="mt-2 text-xs leading-5 text-ink-mute dark:text-carbon-400">JPG, PNG o WebP, hasta 3 MB. Se recomienda formato horizontal 1200 × 630 px.</p>
          <p className="mt-2 text-xs leading-5 text-ink-mute dark:text-carbon-400">La imagen se publica mediante Vercel Blob para que los buscadores y las redes puedan consultarla.</p>
        </div>
        <div>
          <p className="label">Vista previa</p>
          <div role="img" aria-label="Vista previa de la imagen SEO" className="aspect-[1200/630] overflow-hidden rounded-xl border border-stone-200 bg-stone-100 bg-cover bg-center dark:border-carbon-700 dark:bg-carbon-800" style={previewUrl ? { backgroundImage: `url("${previewUrl}")` } : undefined}>
            {!previewUrl && <div className="grid h-full place-items-center px-4 text-center text-sm text-ink-mute dark:text-carbon-400">Selecciona una imagen para ver la portada.</div>}
          </div>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">{message}</p>}
      <button type="submit" disabled={saving} className="btn-primary disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Guardando…" : "Guardar configuración SEO"}</button>
    </form>
  );
}
