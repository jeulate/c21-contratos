"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveAdvisorProfile, type FormState } from "@/app/actions";
import type { AdvisorProfile } from "@/lib/users";
import { isAdvisorProfileComplete } from "@/lib/advisor-profile";
import type { ContractFormOptions } from "@/lib/contract-form-option-defaults";
import { OwnerDocumentField } from "./owner-document-field";
import { ADVISOR_DOCUMENT_TYPES, initialAdvisorDocumentType } from "@/lib/advisor-documents";
import { CorporateSelect } from "./corporate-select";
import { compressBrowserImageToWebp } from "@/lib/compress-browser-image";

const fields = [
  { name: "fullName", label: "Nombre legal completo", type: "text", autoComplete: "name", wide: true },
  { name: "address", label: "Domicilio", type: "text", autoComplete: "street-address", wide: true },
  { name: "mobile", label: "Teléfono móvil", type: "tel", autoComplete: "tel" },
  { name: "whatsapp", label: "WhatsApp", type: "tel", autoComplete: "off" },
  { name: "email", label: "Correo electrónico", type: "email", autoComplete: "email" },
] as const;

type ProfileFormProps = { profile?: AdvisorProfile; identityCities: string[]; profileRoleLabel?: string; profileDescription?: string };

function ProfileFormActions({ uploading, onCancel }: { uploading: boolean; onCancel: () => void }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-stone-200 bg-white px-5 py-4 dark:border-carbon-700 dark:bg-carbon-900 sm:px-6">
      <button type="button" className="btn-ghost" disabled={uploading || pending} onClick={onCancel}>Cancelar</button>
      <button type="submit" data-profile-save className="btn" disabled={uploading || pending}>{pending ? "Guardando…" : "Guardar cambios"}</button>
    </div>
  );
}

export function AdvisorProfileForm({ profile, identityCities, profileRoleLabel = "Asesor", profileDescription = "Estos datos se reutilizarán en tus contratos." }: ProfileFormProps) {
  const [state, action] = useFormState<FormState, FormData>(saveAdvisorProfile, {});
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [stateAtOpen, setStateAtOpen] = useState(state);
  const [savedMessage, setSavedMessage] = useState("");
  const handledSaveRevision = useRef(state.revision ?? "");
  const complete = isAdvisorProfileComplete(profile);
  const [editing, setEditing] = useState(!complete);
  const [documentType, setDocumentType] = useState(() => initialAdvisorDocumentType(profile?.identityDocumentType, profile?.identityNumber));
  const [photoId, setPhotoId] = useState(profile?.photoId ?? "");
  const [photoMimeType, setPhotoMimeType] = useState(profile?.photoMimeType ?? "");
  const [previewUrl, setPreviewUrl] = useState(profile?.photoId ? `/api/profile/avatar?id=${encodeURIComponent(profile.photoId)}` : "");
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");

  useEffect(() => {
    if (state.ok && state.revision && state.revision !== handledSaveRevision.current) {
      handledSaveRevision.current = state.revision;
      dialogRef.current?.close();
      setEditing(false);
      setSavedMessage("Perfil actualizado correctamente.");
      editButtonRef.current?.focus();
      if (photoId) setPreviewUrl(`/api/profile/avatar?id=${encodeURIComponent(photoId)}`);
      router.refresh();
    }
  }, [photoId, router, state.ok, state.revision]);

  useEffect(() => {
    if (!editing) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [editing]);

  function resetEditor() {
    setDocumentType(initialAdvisorDocumentType(profile?.identityDocumentType, profile?.identityNumber));
    setPhotoId(profile?.photoId ?? "");
    setPhotoMimeType(profile?.photoMimeType ?? "");
    setPreviewUrl(profile?.photoId ? `/api/profile/avatar?id=${encodeURIComponent(profile.photoId)}` : "");
    setPhotoError("");
  }

  function openEditor() {
    resetEditor();
    setStateAtOpen(state);
    setSavedMessage("");
    setEditing(true);
  }

  function cancelEditing() {
    if (uploading || dialogRef.current?.querySelector<HTMLButtonElement>("[data-profile-save]")?.disabled) return;
    dialogRef.current?.close();
    setEditing(false);
    resetEditor();
    editButtonRef.current?.focus();
  }

  async function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setPhotoError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Usa una imagen JPG, PNG o WebP.");
      event.currentTarget.value = "";
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressBrowserImageToWebp(file);
      const data = new FormData();
      data.set("file", compressed, compressed.name);
      const response = await fetch("/api/profile/avatar", { method: "POST", body: data });
      if (!response.ok) throw new Error((await response.text()) || "No se pudo cargar la foto.");
      const result = await response.json() as { id: string };
      setPhotoId(result.id);
      setPhotoMimeType(compressed.type);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "No se pudo cargar la foto.");
    } finally {
      setUploading(false);
      event.currentTarget.value = "";
    }
  }

  const image = previewUrl ? (
    <Image src={previewUrl} alt={`Foto de ${profile?.fullName ?? "perfil"}`} width={96} height={96} unoptimized className="h-20 w-20 rounded-full object-cover ring-4 ring-white dark:ring-carbon-800 sm:h-24 sm:w-24" />
  ) : (
    <span className="grid h-20 w-20 place-items-center rounded-full bg-gold-100 text-2xl font-semibold text-gold-800 ring-4 ring-white dark:bg-gold-500/15 dark:text-gold-200 dark:ring-carbon-800">{(profile?.fullName ?? "A").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}</span>
  );

  return (
    <section className="panel p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink dark:text-white">Información personal</h2>
          <p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{profileDescription}</p>
        </div>
        <button ref={editButtonRef} type="button" className="btn-ghost gap-2" onClick={openEditor}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4"><path strokeLinecap="round" strokeLinejoin="round" d="m15 5 4 4M4 20l4-.8L19 8a2.12 2.12 0 0 0-3-3L5 16l-1 4Z" /></svg>
          {complete ? "Editar" : "Completar perfil"}
        </button>
      </div>

      {savedMessage && <p role="status" className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200">{savedMessage}</p>}
      <div className="mt-6">
        <div className="flex flex-wrap items-center gap-4 border-b border-stone-200 pb-6 dark:border-carbon-700">
          {image}
          <div><h3 className="text-lg font-semibold text-ink dark:text-white">{profile?.fullName || "Completa tu información personal"}</h3><p className="mt-1 text-sm text-ink-mute dark:text-carbon-400">{profileRoleLabel} · {initialAdvisorDocumentType(profile?.identityDocumentType, profile?.identityNumber)} {profile?.identityNumber}</p></div>
        </div>
        <dl className="grid gap-x-8 gap-y-5 pt-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ...(initialAdvisorDocumentType(profile?.identityDocumentType, profile?.identityNumber) === "CI" ? [["Lugar de expedición", profile?.identityIssuedIn]] : []), ["Domicilio", profile?.address], ["Teléfono móvil", profile?.mobile],
            ["WhatsApp", profile?.whatsapp], ["Correo electrónico", profile?.email],
          ].map(([label, value]) => <div key={label}><dt className="text-xs text-ink-mute dark:text-carbon-400">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-ink dark:text-carbon-100">{value || "Pendiente"}</dd></div>)}
        </dl>
        {profile?.updatedAt && <p className="mt-6 text-xs text-ink-mute dark:text-carbon-400">Última actualización: {new Date(profile.updatedAt).toLocaleString("es-BO")}</p>}
      </div>
      {editing && (
        <dialog ref={dialogRef} aria-labelledby={titleId} aria-describedby={descriptionId}
          onCancel={(event) => { event.preventDefault(); cancelEditing(); }}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-2xl border border-stone-200 bg-white p-0 text-ink shadow-2xl backdrop:bg-carbon-950/60 backdrop:backdrop-blur-sm dark:border-carbon-700 dark:bg-carbon-900 dark:text-carbon-100">
          <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 dark:border-carbon-700 sm:px-6">
              <div>
                <h2 id={titleId} className="text-lg font-semibold">{complete ? "Editar información personal" : "Completar información personal"}</h2>
                <p id={descriptionId} className="mt-1 text-sm text-ink-mute dark:text-carbon-400">Actualiza tus datos y guarda los cambios.</p>
              </div>
              <button type="button" aria-label="Cerrar edición de perfil" className="btn-ghost grid size-9 shrink-0 place-items-center p-0" onClick={cancelEditing}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-5"><path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </header>
            <form action={action} className="flex min-h-0 flex-col overflow-hidden">
              <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">
                <input type="hidden" name="photoId" value={photoId} />
                <input type="hidden" name="photoMimeType" value={photoMimeType} />
                <div className="flex flex-wrap items-center gap-5 rounded-xl border border-stone-200 p-4 dark:border-carbon-700">
                  {image}
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-ink dark:text-white">Foto de perfil</p>
                    <div className="flex flex-wrap gap-2">
                      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={selectPhoto} />
                      <button type="button" className="btn-ghost" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? "Cargando…" : "Subir foto"}</button>
                    </div>
                    <p className="text-xs text-ink-mute dark:text-carbon-400">JPG, PNG o WebP · se convierte a WebP y se comprime automáticamente a 1 MB o menos</p>
                    {photoError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{photoError}</p>}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {fields.slice(0, 1).map((field) => (
                    <div key={field.name} className={"wide" in field && field.wide ? "sm:col-span-2" : ""}>
                      <label className="label" htmlFor={field.name}>{field.label}</label>
                      <input id={field.name} name={field.name} type={field.type} defaultValue={profile?.[field.name] ?? ""} className="input" autoComplete={field.autoComplete} required />
                    </div>
                  ))}
                  <OwnerDocumentField id="identityNumber" name="identityNumber" typeName="identityDocumentType"
                    initialNumber={profile?.identityNumber} selectedType={documentType} documentTypes={ADVISOR_DOCUMENT_TYPES}
                    onTypeChange={(type) => setDocumentType(initialAdvisorDocumentType(type))} />
                  {documentType === "CI" && <div>
                    <label className="label" htmlFor="identityIssuedIn">Lugar de expedición</label>
                    <CorporateSelect id="identityIssuedIn" name="identityIssuedIn" defaultValue={profile?.identityIssuedIn ?? ""} options={[...new Set([...identityCities, ...(profile?.identityIssuedIn ? [profile.identityIssuedIn] : [])])].map((city) => ({ value: city, label: city }))} searchable searchPlaceholder="Buscar ciudad..." required />
                  </div>}
                  {fields.slice(1).map((field) => (
                    <div key={field.name} className={"wide" in field && field.wide ? "sm:col-span-2" : ""}>
                      <label className="label" htmlFor={field.name}>{field.label}</label>
                      <input id={field.name} name={field.name} type={field.type} defaultValue={profile?.[field.name] ?? ""} className="input" autoComplete={field.autoComplete} required />
                    </div>
                  ))}
                </div>
                {profile?.updatedAt && <p className="text-xs text-ink-mute dark:text-carbon-400">Última actualización: {new Date(profile.updatedAt).toLocaleString("es-BO")}</p>}
                {state !== stateAtOpen && state.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{state.error}</p>}
              </div>
              <ProfileFormActions uploading={uploading} onCancel={cancelEditing} />
            </form>
          </div>
        </dialog>
      )}
    </section>
  );
}
