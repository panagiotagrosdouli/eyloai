import React from 'react';

const BRAND_ASSETS = {
  eylo: `${import.meta.env.BASE_URL}brand/eylo-light.svg`,
  eyra: `${import.meta.env.BASE_URL}brand/eyra-identity-light.webp`,
};

const EYRA_ORB = `${import.meta.env.BASE_URL}brand/eyra-runtime-orb.webp`;

const SIZE_CLASSES = {
  eylo: {
    compact: 'h-12 w-[4.5rem]',
    nav: 'h-14 w-[5.25rem] sm:h-16 sm:w-24',
    panel: 'h-24 w-36 sm:h-28 sm:w-44',
    hero: 'h-40 w-60 max-w-full sm:h-48 sm:w-72',
  },
  eyra: {
    compact: 'h-9 w-[8.5rem]',
    nav: 'h-12 w-[10.5rem] sm:h-14 sm:w-[12.5rem]',
    panel: 'h-14 w-[12.5rem] sm:h-16 sm:w-[14.5rem]',
    hero: 'h-24 w-[20rem] max-w-full sm:h-28 sm:w-[24rem]',
  },
};

export default function BrandLogo({
  brand = 'eylo',
  size = 'nav',
  className = '',
  decorative = false,
  priority = false,
}) {
  const normalizedBrand = BRAND_ASSETS[brand] ? brand : 'eylo';
  const label = normalizedBrand.toUpperCase();

  return (
    <span
      className={`relative block shrink-0 overflow-hidden ${normalizedBrand === 'eylo' ? 'bg-transparent' : 'rounded-xl border border-slate-200 bg-white dark:border-slate-600'} ${SIZE_CLASSES[normalizedBrand][size] || SIZE_CLASSES[normalizedBrand].nav} ${className}`}
    >
      <img
        src={BRAND_ASSETS[normalizedBrand]}
        alt={decorative ? '' : label}
        aria-hidden={decorative ? 'true' : undefined}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding={priority ? 'auto' : 'async'}
        className={`${normalizedBrand === 'eylo' ? 'company-brand' : ''} absolute inset-0 h-full w-full object-center object-contain`}
      />
    </span>
  );
}

// An <img>, not a CSS background: page themes restyle `.bg-white` with the
// `background` shorthand, which reset the size and position and left only a
// corner of the sphere visible.
export function EyraOrb({ className = '', decorative = true }) {
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'EYRA'}
      aria-hidden={decorative ? 'true' : undefined}
      className={`relative block shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-600 ${className}`}
    >
      <img src={EYRA_ORB} alt="" width="128" height="128" decoding="async" className="absolute inset-0 h-full w-full object-contain" />
    </span>
  );
}
