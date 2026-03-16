export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, " ")
    .replace(/[^a-z0-9а-яё]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function stripHtml(input: string | null | undefined) {
  return (input ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
