interface AtelierLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom architectural isometric "A"-prism monogram for ATELIER 3D.
 * Monochrome-first: inherits currentColor with subtle geometric facet opacity.
 */
export function AtelierLogo({ size = 22, className }: AtelierLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 28 28"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Left solid architectural facet */}
      <path d="M14 2.5L4 24.5H9.2L14 13.6V2.5Z" fill="currentColor" />
      {/* Right mid-tone spatial facet */}
      <path
        d="M14 2.5L24 24.5H18.8L14 13.6V2.5Z"
        fill="currentColor"
        fillOpacity="0.34"
      />
      {/* Isometric studio crossbar plane */}
      <path d="M9.6 18.8L14 16.4L18.4 18.8L14 21.2L9.6 18.8Z" fill="currentColor" />
      {/* Precision apex hairline */}
      <path
        d="M14 2.5V13.6"
        stroke="currentColor"
        strokeWidth="0.75"
        strokeOpacity="0.2"
      />
    </svg>
  );
}
