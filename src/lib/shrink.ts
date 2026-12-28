/** In the browser: makes a photo small before it is sent, because the server takes 4 MB at most and hall wifi is slow. */
export async function shrink(file: File, longest = 2000, quality = 0.82): Promise<File> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", quality));
  if (!blob) throw new Error("not a picture");
  return new File([blob], "photo.webp", { type: blob.type });
}
