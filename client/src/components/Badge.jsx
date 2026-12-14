// Small pill label: discounts, statuses, roles.
const VARIANTS = {
  brand: "bg-linear-to-b from-brand-500 to-brand-600 text-white shadow-[0_2px_0_var(--color-brand-800)]",
  soft: "bg-brand-100 text-brand-700",
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-danger/12 text-[#a82640]",
  neutral: "bg-white/85 text-[#4a5045] border border-brand-line",
};

function Badge({ variant = "soft", className = "", children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export default Badge;
