import { Link } from "react-router-dom";
import { LoaderCircle } from "lucide-react";

// Each variant = background + text colour + two CSS variables (--edge, --glow)
// that the "btn-3d" effect in index.css reads to draw the raised 3D edge.
const VARIANTS = {
  primary:
    "bg-linear-to-b from-brand-500 to-brand-600 text-white [--edge:var(--color-brand-800)] [--glow:var(--color-brand-glow)]",
  soft:
    "bg-linear-to-b from-brand-50 to-brand-100 text-brand-700 [--edge:var(--color-brand-300)] [--glow:var(--color-brand-shade)]",
  glass:
    "bg-linear-to-b from-white to-cream text-ink border border-white/90 [--edge:var(--color-brand-200)] [--glow:var(--color-brand-shade)]",
  light:
    "bg-linear-to-b from-white to-[#f3eee6] text-brand-800 [--edge:var(--color-brand-200)] [--glow:color-mix(in_oklab,var(--color-brand-900)_55%,transparent)]",
  danger:
    "bg-linear-to-b from-[#d23f5a] to-[#b42a44] text-white [--edge:#8e1f35] [--glow:rgb(194_51_77/0.5)]",
  // Ghost has no 3D edge: a quiet button for less important actions.
  ghost: "text-ink hover:bg-white/70 hover:text-brand-700 active:scale-95 transition",
};

const SIZES = {
  sm: "h-9 px-3.5 text-xs rounded-xl gap-1.5 [&_svg]:size-3.5",
  md: "h-11 px-5 text-sm rounded-2xl gap-2 [&_svg]:size-4",
  lg: "h-13 px-7 text-[15px] rounded-2xl gap-2.5 [&_svg]:size-4.5",
};

// One button for the whole app.
// - variant: primary | soft | glass | light | danger | ghost
// - size: sm | md | lg
// - loading: shows a spinner and blocks clicks
// - to: renders a router <Link> instead (for navigation)
// - href: renders a plain <a> (e.g. "#products" to scroll on the same page)
function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled = false,
  to,
  href,
  type = "button",
  className = "",
  children,
  ...rest
}) {
  const isDisabled = disabled && !loading;

  const classes = [
    "inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap select-none cursor-pointer",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
    SIZES[size],
    // Disabled = flat grey, no 3D edge, so it clearly can't be pressed.
    isDisabled ? "bg-stone-200 text-stone-600 cursor-not-allowed!" : VARIANTS[variant],
    !isDisabled && variant !== "ghost" ? "btn-3d" : "",
    // While loading, keep the colours but ignore the mouse (no hover/press).
    loading ? "pointer-events-none opacity-90" : "",
    fullWidth ? "w-full" : "",
    className,
  ].join(" ");

  const content = (
    <>
      {loading && <LoaderCircle className="animate-spin" aria-hidden="true" />}
      {children}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} {...rest}>
        {content}
      </a>
    );
  }

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {content}
    </button>
  );
}

export default Button;
