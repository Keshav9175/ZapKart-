// A round filter pill (e.g. category filters on Home).
// The active chip is solid green; the others are glass. Both press down when clicked.
function Chip({ active = false, className = "", children, ...rest }) {
  const look = active
    ? "bg-linear-to-b from-brand-500 to-brand-600 text-white [--edge:var(--color-brand-800)] [--glow:var(--color-brand-glow)]"
    : "bg-white/60 backdrop-blur-xl border border-white/85 text-ink hover:text-brand-700 [--edge:var(--color-brand-200)] [--glow:var(--color-brand-shade)]";

  return (
    <button
      type="button"
      aria-pressed={active}
      className={`btn-3d h-10 cursor-pointer rounded-full px-4.5 text-[13px] font-medium whitespace-nowrap ${look} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export default Chip;
