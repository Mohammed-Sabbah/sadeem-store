const policies = {
  product: { size: 1600, quality: 0.82 },
  logo: { size: 512, quality: 0.85 },
};

export const unreadableImage = 'تعذّرت قراءة الصورة على هذا الجهاز. احفظ نسخة جديدة بصيغة JPG أو PNG من محرر الصور ثم اخترها مجدداً.';

export async function compressImage(file: File, kind: keyof typeof policies = 'product'): Promise<File> {
  const { size, quality } = policies[kind];
  const url = URL.createObjectURL(file);
  let bitmap: ImageBitmap | undefined;
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      // Some mobile browsers cannot decode a gallery file via its object URL.
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        throw new Error(unreadableImage);
      }
    }
    const width = bitmap?.width ?? image.naturalWidth;
    const height = bitmap?.height ?? image.naturalHeight;
    if (!width || !height) throw new Error(unreadableImage);
    const scale = Math.min(1, size / Math.max(width, height));
    if (scale === 1 && file.type === 'image/webp' && file.size <= 512 * 1024) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap ?? image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    // Browsers without a WebP encoder may return PNG. Let Sharp handle the original.
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: blob.type });
  } finally {
    bitmap?.close();
    URL.revokeObjectURL(url);
  }
}
