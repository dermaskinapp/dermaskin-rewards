// Placeholder butterfly mark. Replace the paths with the real Dermaskin
// butterfly outline once the logo files are supplied.
export function Butterfly({
  filled = false,
  size = 32,
  className,
  title,
}: {
  filled?: boolean;
  size?: number;
  className?: string;
  title?: string;
}) {
  const wings = (
    <>
      <path d="M32 29C25 12 8 8 8 21c0 10 13 12 24 10Z" />
      <path d="M32 33c-11 0-20 6-16 15 4 7 13 1 16-10Z" />
      <path d="M32 19c-1-6-4-9-7-10" fill="none" />
    </>
  );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {title ? <title>{title}</title> : null}
      {wings}
      <g transform="matrix(-1 0 0 1 64 0)">{wings}</g>
      <path d="M32 19v29" fill="none" />
    </svg>
  );
}
