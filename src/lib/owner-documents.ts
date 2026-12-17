export const OWNER_DOCUMENT_TYPES = ["CI", "CI extranjero", "Pasaporte"] as const;
export type OwnerDocumentType = (typeof OWNER_DOCUMENT_TYPES)[number] | "DNI" | "Otro";

const ciPattern = String.raw`[0-9]{4,12}(?:-(?=[A-Za-z0-9]{2,3}$)(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{2,3})?`;
const documentPattern = String.raw`(?=.*[\p{L}\p{N}])[\p{L}\p{N} .\x2d\x2f]{1,40}`;

export function isOwnerDocumentType(value: unknown): value is OwnerDocumentType {
  return OWNER_DOCUMENT_TYPES.some((type) => type === value) || value === "DNI" || value === "Otro";
}

export function ownerDocumentPattern(type: OwnerDocumentType) {
  if (type === "CI") return ciPattern;
  if (type === "CI extranjero") return String.raw`(?:[Ee]-)?[0-9]{4,12}`;
  return documentPattern;
}

export function validOwnerDocument(value: string, type: OwnerDocumentType) {
  return new RegExp(`^(?:${ownerDocumentPattern(type)})$`, "u").test(value.trim());
}

export function initialOwnerDocumentType(saved: unknown, number?: string): OwnerDocumentType {
  if (saved === "CI" || saved === "CI extranjero" || saved === "Pasaporte") return saved;
  if (saved === "DNI" || saved === "Otro") return number && /^[Ee]-/.test(number) ? "CI extranjero" : number && validOwnerDocument(number, "CI") ? "CI" : "Pasaporte";
  return !number || validOwnerDocument(number, "CI") ? "CI" : /^[Ee]-/.test(number) ? "CI extranjero" : "Pasaporte";
}

export function needsOwnerOrigin(type: OwnerDocumentType) {
  return type === "Pasaporte";
}

export function ownerDocumentHelp(type: OwnerDocumentType) {
  if (type === "CI") return "Ingresa 4–12 dígitos y, si corresponde, el complemento con guion. Ejemplo: 785462-1D.";
  if (type === "CI extranjero") return "Cédula boliviana para extranjeros. Ingresa el número con o sin el prefijo E-.";
  if (type === "Pasaporte") return "Ingresa el número del pasaporte y registra su lugar de origen.";
  return "Ingresa el número del documento.";
}

export function ownerIdentityClause(type: OwnerDocumentType, number: string, origin = "") {
  const document = number.trim();
  if (!document) return "";
  if (type === "CI") return `titular de la Cédula de Identidad N.º ${document}`;
  if (type === "CI extranjero") return `titular de la Cédula de Identidad para extranjero E- ${document.replace(/^[Ee]-/, "")}`;
  if (type === "Pasaporte") return `titular con pasaporte (${origin.trim()}) nro. ${document}`;
  if (type === "DNI") return `titular del DNI N.º ${document}`;
  return `titular del documento N.º ${document}`;
}

export function ownerIdentityLabel(type: OwnerDocumentType, number: string, origin = "") {
  const document = number.trim();
  if (!document) return "";
  if (type === "CI") return `Cédula de Identidad N.º ${document}`;
  if (type === "CI extranjero") return `Cédula de Identidad para extranjero E- ${document.replace(/^[Ee]-\s*/, "")}`;
  if (type === "Pasaporte") return `Pasaporte (${origin.trim()}) nro. ${document}`;
  if (type === "DNI") return `DNI N.º ${document}`;
  return document;
}

export function ownerDesignation(count: number) {
  return count === 1
    ? "quien en adelante y para los efectos del presente contrato se denominará “EL PROPIETARIO”"
    : "quienes en adelante y para los efectos del presente contrato se denominarán “LOS PROPIETARIOS”";
}

// Keep the document wording of previously saved contracts when rendering them.
export function storedOwnerDocumentType(saved: unknown, number?: string): OwnerDocumentType {
  return isOwnerDocumentType(saved) ? saved : initialOwnerDocumentType(saved, number);
}
