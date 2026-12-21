interface OrbitalMarkProps {
  size?: number;
  className?: string;
  title?: string;
}

/** Marca do Orbe: núcleo + órbitas cruzadas + satélite. */
export function OrbitalMark({ size = 34, className, title = 'Orbe' }: OrbitalMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      className={className}
      role="img"
      aria-label={title}
    >
      <circle cx="22" cy="22" r="5.4" fill="currentColor" />
      <ellipse
        cx="22"
        cy="22"
        rx="19"
        ry="8.2"
        stroke="currentColor"
        strokeWidth="1.7"
        transform="rotate(-28 22 22)"
      />
      <ellipse
        cx="22"
        cy="22"
        rx="19"
        ry="8.2"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.5"
        transform="rotate(34 22 22)"
      />
      <circle cx="37.2" cy="13.2" r="2.5" fill="currentColor" />
      <circle cx="8.2" cy="31.2" r="1.5" fill="currentColor" opacity="0.75" />
    </svg>
  );
}
