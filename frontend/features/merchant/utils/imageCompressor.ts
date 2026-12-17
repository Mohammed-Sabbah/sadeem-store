const policies = {
  product: { size: 1600, quality: 0.82 },
  logo: { size: 512, quality: 0.85 },
};

export async function compressImage(file: File, kind: keyof typeof policies = 'product'): Promise<File> {
  const { size, quality } = policies[kind];
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
    if (scale === 1 && file.type === 'image/webp' && file.size <= 512 * 1024) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    // Browsers without a WebP encoder may return PNG. Let Sharp handle the original.
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: blob.type });
  } finally {
    URL.revokeObjectURL(url);
  }
}
