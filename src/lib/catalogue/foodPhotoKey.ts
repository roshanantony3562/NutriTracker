/** Lookup key for a food's verified photo: the name, lower-cased with spacing and accents normalised. */
export function foodPhotoKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
