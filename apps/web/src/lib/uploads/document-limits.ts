// Limits for documents users upload (shared by the browser and the API).

/** Largest PDF/PPTX a user can upload. */
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const MAX_DOCUMENT_MB = MAX_DOCUMENT_BYTES / 1024 / 1024;

/**
 * Files up to this size may also go through the app's own /api/upload route
 * (Vercel caps a function request body at 4.5 MB).
 */
export const MAX_PROXY_UPLOAD_BYTES = 4 * 1024 * 1024;
