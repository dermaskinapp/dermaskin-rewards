import { BUTTERFLY_PATH, BUTTERFLY_VIEWBOX } from "./butterfly-path";

// The Dermaskin butterfly. Colour comes from the text colour (e.g. text-sage),
// so the same mark serves as logo, filled stamp and faded empty stamp.
export function Butterfly({
  size = 32,
  className,
  title,
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={BUTTERFLY_VIEWBOX}
      preserveAspectRatio="xMidYMid meet"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <path d={BUTTERFLY_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
