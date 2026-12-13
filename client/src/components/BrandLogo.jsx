/**
 * Unified FreelanceFlow 3-bar staggered logo mark matched to Cloud x Graphite x Coral.
 */
export function BrandMark({ size = 32, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect width="40" height="40" rx="9" fill="#292D35" />
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="8.25"
        stroke="#FFFFFF"
        strokeOpacity="0.14"
        strokeWidth="1.5"
      />
      <rect x="9" y="9" width="22" height="6" rx="3" fill="#F4F5F7" />
      <rect x="9" y="18" width="17" height="6" rx="3" fill="#FF786B" />
      <rect x="9" y="27" width="10" height="5" rx="2.5" fill="#FFC1B8" />
    </svg>
  );
}

export function BrandLogo({ dark = false, markSize = 32, textClassName = 'text-base' }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <BrandMark size={markSize} />
      <span
        className={`font-display font-bold tracking-tight ${
          dark ? 'text-white' : 'text-[var(--ff-graphite)]'
        } ${textClassName}`}
      >
        Freelance
        <span className={dark ? 'text-[var(--ff-coral)]' : 'text-[var(--ff-coral-text)]'}>Flow</span>
      </span>
    </span>
  );
}

export default BrandLogo;
