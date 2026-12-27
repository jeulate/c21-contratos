import { initialAdvisorDocumentType, hasValidAdvisorIdentity } from "./advisor-documents";
import type { AdvisorProfile } from "./users";

export function isAdvisorProfileComplete(profile?: AdvisorProfile) {
  if (!profile) return false;
  const type = initialAdvisorDocumentType(profile.identityDocumentType, profile.identityNumber);
  if (profile.identityDocumentType !== undefined &&
      !hasValidAdvisorIdentity(profile.identityDocumentType, profile.identityNumber, profile.identityIssuedIn ?? "")) return false;
  return Boolean([
    profile.fullName,
    profile.identityNumber,
    type === "CI extranjero" ? "CI extranjero" : profile.identityIssuedIn,
    profile.address,
    profile.mobile,
    profile.whatsapp,
    profile.email,
    profile.photoId,
    profile.photoMimeType,
  ].every((value) => typeof value === "string" && value.trim().length > 0));
}
