const widths = { thumbnail: 96, cart: 160, card: 400, detail: 900, zoom: 1600 } as const;

// Only transform plain, versioned Cloudinary uploads. Leave signed URLs,
// previews and existing transformations untouched.
const upload = /^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/v\d+\/(?:(?:products|variants)\/)?[\w-]+\.(?:webp|jpe?g|png)$/;

export function productImageUrl(src: string, size: keyof typeof widths): string {
  if (!upload.test(src)) return src;
  return src.replace('/image/upload/', `/image/upload/c_limit,w_${widths[size]},f_auto,q_auto/`);
}

export function productDetailImage(src: string) {
  const detail = productImageUrl(src, 'detail');
  if (detail === src) return { src };
  return {
    src: detail,
    srcSet: `${productImageUrl(src, 'card')} ${widths.card}w, ${detail} ${widths.detail}w`,
    sizes: '(max-width: 800px) 100vw, 480px',
  };
}
