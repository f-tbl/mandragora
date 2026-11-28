// Client-only. Re-encoding through a canvas also drops EXIF, including any GPS tag
// the camera wrote into the photo (SPEC §6).
const MAX_SIDE = 1568;
const QUALITY = 0.8;

export async function compressPhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d context unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      QUALITY,
    ),
  );
  return new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, {
    type: "image/jpeg",
  });
}
