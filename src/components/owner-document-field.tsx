"use client";

import { useState } from "react";
import { initialOwnerDocumentType, OWNER_DOCUMENT_TYPES, ownerDocumentHelp, ownerDocumentPattern, type OwnerDocumentType } from "@/lib/owner-documents";
import { CorporateSelect } from "./corporate-select";

export function OwnerDocumentField({
  id, name, typeName, initialType, selectedType, initialNumber, value, onChange, onTypeChange, className, invalid, feedback, required = true, documentTypes = OWNER_DOCUMENT_TYPES,
}: {
  documentTypes?: readonly OwnerDocumentType[];
  id: string;
  name?: string;
  typeName?: string;
  initialType?: unknown;
  selectedType?: OwnerDocumentType;
  initialNumber?: string;
  value?: string;
  onChange?: (value: string) => void;
  onTypeChange?: (value: string) => void;
  className?: string;
  invalid?: boolean;
  required?: boolean;
  feedback?: React.ReactNode;
}) {
  const [localType, setType] = useState(() => initialOwnerDocumentType(initialType, initialNumber));
  const type = selectedType ?? localType;
  return <div className="grid min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-start gap-2 sm:gap-3 sm:col-span-2">
    <div className="min-w-0">
      <label className="label whitespace-nowrap" htmlFor={`${id}-type`} title="Tipo de documento">Tipo</label>
      <CorporateSelect
        id={`${id}-type`}
        name={typeName}
        ariaLabel="Tipo de documento"
        value={type}
        options={documentTypes.map((item) => ({ value: item, label: item }))}
        onValueChange={(next) => {
          const selected = initialOwnerDocumentType(next);
          setType(selected);
          onTypeChange?.(selected);
        }}
        required
      />
    </div>
    <div className="min-w-0">
      <label className="label truncate whitespace-nowrap" htmlFor={id} title="Número de documento">Número de documento</label>
      <input
        id={id}
        name={name}
        value={value}
        defaultValue={value === undefined ? initialNumber : undefined}
        onChange={onChange ? (event) => onChange(event.currentTarget.value) : undefined}
        className={`input ${className ?? ""}`}
        placeholder={type === "CI" ? "Ej.: 785462-1D" : type === "CI extranjero" ? "Ej.: E-10131360" : "Ej.: AB123456"}
        required={required}
        pattern={ownerDocumentPattern(type)}
        maxLength={type === "CI" ? 16 : 40}
        aria-invalid={invalid}
        aria-describedby={`${id}Help${invalid ? ` ${id}Feedback` : ""}`}
        title={ownerDocumentHelp(type)}
      />
      <p id={`${id}Help`} className="mt-1 text-xs text-ink-mute dark:text-carbon-400">{ownerDocumentHelp(type)}</p>
      {feedback}
    </div>
  </div>;
}
