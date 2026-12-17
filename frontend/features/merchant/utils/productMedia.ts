export const MAX_PRODUCT_IMAGES = 5;

export const isProductImageFile = (file: File) =>
  ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
  file.size > 0 && file.size <= 10 * 1024 * 1024;
