export const OWNER_DOCUMENT_TYPES = ["CI", "DNI", "Otro"] as const;
export type OwnerDocumentType = (typeof OWNER_DOCUMENT_TYPES)[number];

const ciPattern = String.raw`[0-9]{4,12}(?:-(?=[A-Za-z0-9]{2,3}$)(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{2,3})?`;
const documentPattern = String.raw`(?=.*[\p{L}\p{N}])[\p{L}\p{N} .\x2d\x2f]{1,40}`;

export function isOwnerDocumentType(value: unknown): value is OwnerDocumentType {
  return OWNER_DOCUMENT_TYPES.some((type) => type === value);
}

export function ownerDocumentPattern(type: OwnerDocumentType) {
  return type === "CI" ? ciPattern : documentPattern;
}

export function validOwnerDocument(value: string, type: OwnerDocumentType) {
  return new RegExp(`^(?:${ownerDocumentPattern(type)})$`, "u").test(value.trim());
}

export function initialOwnerDocumentType(saved: unknown, number?: string): OwnerDocumentType {
  if (isOwnerDocumentType(saved)) return saved;
  return !number || validOwnerDocument(number, "CI") ? "CI" : "Otro";
}

export function ownerDocumentHelp(type: OwnerDocumentType) {
  if (type === "CI") return "Ingresa 4–12 dígitos y, si corresponde, el complemento con guion. Ejemplo: 785462-1D.";
  if (type === "DNI") return "Ingresa el DNI tal como figura en el documento.";
  return "Ingresa el documento completo, incluidas letras, prefijos o guiones. Ejemplo: E-10131360.";
}
