import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// A labelled text input with optional icon, hint and error message.
// Every other prop (value, onChange, required, placeholder...) passes straight to <input>.
// Password inputs get a show/hide eye button automatically.
function Input({ label, error, hint, icon: Icon, type = "text", className = "", id, ...rest }) {
  // useId gives a unique id, so clicking the <label> focuses this exact input.
  const autoId = useId();
  const inputId = id || autoId;

  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";

  const inputClasses = [
    "h-12 w-full rounded-2xl border-[1.5px] bg-white/75 text-sm text-ink outline-none transition",
    "shadow-[inset_0_2px_4px_rgb(0_0_0/0.04)] placeholder:text-muted/70",
    "focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/15",
    Icon ? "pl-11" : "pl-4",
    isPassword ? "pr-12" : "pr-4",
    error ? "border-danger" : "border-brand-line",
  ].join(" ");

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="text-[13px] font-medium text-ink">
          {label}
        </label>
      )}

      <div className="relative">
        {Icon && (
          <Icon
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-muted"
          />
        )}

        <input
          id={inputId}
          type={isPassword && showPassword ? "text" : type}
          className={inputClasses}
          aria-invalid={error ? true : undefined}
          {...rest}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-xl text-muted transition hover:bg-brand-50 hover:text-brand-700"
          >
            {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
          </button>
        )}
      </div>

      {error ? (
        <p className="text-xs font-medium text-danger">{error}</p>
      ) : (
        hint && <p className="text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

export default Input;
