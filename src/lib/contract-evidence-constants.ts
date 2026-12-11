export const MIN_CONTRACT_EVIDENCE_IMAGES = 3;
export const MAX_CONTRACT_EVIDENCE_IMAGES = 20;
export const MAX_CONTRACT_EVIDENCE_BYTES = 1024 * 1024;
export const MAX_CONTRACT_EVIDENCE_SOURCE_BYTES = 50 * 1024 * 1024;
// Keep uploaded PDFs below Vercel's 4.5 MB request-body cap. Raise this when
// moving the upload endpoint behind a VPS proxy configured for larger bodies.
export const MAX_CONTRACT_EVIDENCE_PDF_BYTES = 4 * 1024 * 1024;
