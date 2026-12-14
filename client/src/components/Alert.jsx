import { CircleAlert, CircleCheck, Info } from "lucide-react";

const STYLES = {
  error: { box: "bg-[#fce1e6]/85 border-danger/20 text-[#9e2239]", Icon: CircleAlert },
  success: { box: "bg-[#dcf3e6]/85 border-success/20 text-[#12653f]", Icon: CircleCheck },
  info: { box: "bg-brand-50/85 border-brand-200 text-brand-800", Icon: Info },
};

// A coloured message box. Renders nothing when there is no message,
// so pages can write <Alert>{error}</Alert> without an extra "if".
function Alert({ variant = "error", className = "", children }) {
  if (!children) return null;

  const { box, Icon } = STYLES[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium backdrop-blur animate-fade-up ${box} ${className}`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export default Alert;
