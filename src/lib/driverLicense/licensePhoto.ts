export const LICENSE_PHOTO_MAX_EDGE = 1600;
export const LICENSE_PHOTO_MAX_BYTES = 450_000;
export const LICENSE_PHOTO_QUALITY = 0.72;

export function licensePhotoTooLarge(bytes: number, maxBytes = LICENSE_PHOTO_MAX_BYTES): boolean {
  return bytes > maxBytes;
}

export async function compressLicensePhoto(file: Blob, maxEdge = LICENSE_PHOTO_MAX_EDGE, quality = LICENSE_PHOTO_QUALITY): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas_unavailable");
    context.drawImage(bitmap, 0, 0, width, height);
    let nextQuality = quality;
    let dataUrl = canvas.toDataURL("image/jpeg", nextQuality);
    while (dataUrl.length > LICENSE_PHOTO_MAX_BYTES * 1.37 && nextQuality > 0.45) {
      nextQuality -= 0.08;
      dataUrl = canvas.toDataURL("image/jpeg", nextQuality);
    }
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  } finally {
    bitmap.close();
  }
}

export async function decodeLicensePhoto(file: Blob): Promise<string | null> {
  const { decodeLicenseBarcode, imageDataFromFile } = await import("@/lib/driverLicense/decodeLicenseBarcode");
  const frames = await imageDataFromFile(file);
  for (const frame of frames) {
    const text = await decodeLicenseBarcode(frame);
    if (text) return text;
  }
  return null;
}
