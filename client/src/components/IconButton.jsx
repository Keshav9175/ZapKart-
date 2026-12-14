// A small square button that only shows an icon (delete, close...).
// "label" is required: screen readers read it, because there is no visible text.
const VARIANTS = {
  default: "text-muted hover:bg-white/80 hover:text-brand-700",
  danger: "text-muted hover:bg-danger/10 hover:text-danger",
};

function IconButton({ label, variant = "default", className = "", children, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-90 [&_svg]:size-4.5 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export default IconButton;
