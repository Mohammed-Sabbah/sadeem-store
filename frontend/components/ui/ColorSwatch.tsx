import { resolveColorSwatch } from '@/shared/lib/colorSwatches';

interface ColorSwatchProps {
  value: string;
  size?: 'sm' | 'lg';
  active?: boolean;
}

// The adjacent label always carries the merchant's original color name.
export function ColorSwatch({ value, size = 'sm', active = false }: ColorSwatchProps) {
  const swatch = resolveColorSwatch(value);
  const style = swatch.kind === 'solid'
    ? { backgroundColor: swatch.color }
    : swatch.kind === 'transparent'
      ? { background: 'repeating-conic-gradient(#cbd5e1 0 25%, white 0 50%) 0 0 / 8px 8px' }
      : swatch.kind === 'multicolor'
        ? { background: 'conic-gradient(#ef4444, #facc15, #22c55e, #06b6d4, #6366f1, #ec4899, #ef4444)' }
        : undefined;

  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 rounded-full transition-transform ${
        size === 'lg' ? 'size-7 border-2' : 'size-5 border'
      } ${
        swatch.kind === 'unknown'
          ? 'border-dashed border-slate-400'
          : 'border-white shadow-[inset_0_0_0_1px_#00000018]'
      } ${active ? 'ring-2 ring-[var(--brand-primary)] scale-105' : ''}`}
      style={style}
    />
  );
}
