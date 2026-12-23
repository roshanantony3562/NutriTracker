/** Largest photo the app accepts. Vercel refuses request bodies over 4.5 MB before they reach the app. */
export const MAX_PHOTO_MB = 4;
export const MAX_PHOTO_BYTES = MAX_PHOTO_MB * 1024 * 1024;
