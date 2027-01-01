import React from 'react';
import { validateLogoImagePayload } from '../game/phase3';
import type { BrandIdentity, BrandLogoGlyph, BrandLogoShape } from '../game/phase3Types';

export function BrandLogo({ brand, size = 64 }: { brand: BrandIdentity; size?: number }) {
  if (brand.imageDataUrl && validateLogoImagePayload(brand.imageDataUrl).ok) {
    return (
      <img
        src={brand.imageDataUrl}
        alt="Company logo"
        style={{ width: size, height: size }}
        className="rounded-xl border-2 border-white object-cover shadow-sm"
      />
    );
  }
  const clip: Record<BrandLogoShape, string> = {
    hex: 'polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0% 50%)',
    circle: 'circle(50% at 50% 50%)',
    shield: 'polygon(6% 8%, 94% 8%, 94% 56%, 50% 98%, 6% 56%)',
    diamond: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
    bolt: 'polygon(58% 0%, 22% 56%, 46% 56%, 40% 100%, 80% 40%, 54% 40%)',
    star: 'polygon(50% 0%, 63% 34%, 98% 36%, 70% 58%, 80% 94%, 50% 72%, 20% 94%, 30% 58%, 2% 36%, 37% 34%)',
    orbit: 'circle(46% at 50% 50%)',
  };
  const glyph: Record<BrandLogoGlyph, string> = {
    none: '',
    bolt: '⚡',
    star: '★',
    leaf: '❧',
    orbit: '◍',
    arrow: '➜',
    crown: '♛',
    spark: '✦',
  };
  return (
    <div
      className="relative flex items-center justify-center"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(160deg, ${brand.primaryColor}, ${brand.secondaryColor})`,
        clipPath: clip[brand.shape] ?? clip.hex,
      }}
      data-testid="brand-logo"
    >
      <div className="flex flex-col items-center leading-none" style={{ color: brand.accentColor }}>
        {brand.glyph !== 'none' && <span style={{ fontSize: size * 0.24 }}>{glyph[brand.glyph]}</span>}
        <span className="font-display font-extrabold tracking-tight" style={{ fontSize: size * 0.24 }}>
          {brand.logoMark}
        </span>
      </div>
    </div>
  );
}
