const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export function getImageValidationError(file: Blob): string | null {
  if (!IMAGE_TYPES.has(file.type))
    return "Choose a JPEG, PNG, GIF or WebP image.";
  if (!file.size) return "The selected image is empty.";
  if (file.size > MAX_IMAGE_BYTES) return "Image size must not exceed 3 MB.";
  return null;
}
export function getNonFiniteField(value: unknown, path = ""): string | null {
  if (typeof value === "number" && !Number.isFinite(value)) return path;
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      const result = getNonFiniteField(child, path ? `${path}.${key}` : key);
      if (result !== null) return result;
    }
  }
  return null;
}
