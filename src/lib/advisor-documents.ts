import { validOwnerDocument } from "./owner-documents";

export const ADVISOR_DOCUMENT_TYPES = ["CI", "CI extranjero"] as const;
export type AdvisorDocumentType = (typeof ADVISOR_DOCUMENT_TYPES)[number];

export function initialAdvisorDocumentType(saved: unknown, number = ""): AdvisorDocumentType {
  if (saved === "CI" || saved === "CI extranjero") return saved;
  return /^[Ee]-/.test(number.trim()) ? "CI extranjero" : "CI";
}

export function normalizeAdvisorIdentityNumber(number: string, type: AdvisorDocumentType) {
  const value = number.trim();
  return type === "CI extranjero" ? `E-${value.replace(/^[Ee]-/, "")}` : value.toUpperCase();
}

export function hasValidAdvisorIdentity(type: unknown, number: string, issuedIn: string) {
  if (type !== "CI" && type !== "CI extranjero") return false;
  return validOwnerDocument(number, type) && (type === "CI extranjero" || issuedIn.trim().length >= 2);
}
