import { useId } from "react";
import { ChevronDown } from "lucide-react";

// A labelled dropdown that matches <Input>. Pass <option> elements as children.
function Select({ label, className = "", id, children, ...rest }) {
  const autoId = useId();
  const selectId = id || autoId;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label htmlFor={selectId} className="text-[13px] font-medium text-ink">
          {label}
        </label>
      )}

      <div className="relative">
        {/* appearance-none hides the browser's own arrow, so we can draw ours */}
        <select
          id={selectId}
          className="h-12 w-full cursor-pointer appearance-none rounded-2xl border-[1.5px] border-brand-line bg-white/75 pl-4 pr-11 text-sm text-ink outline-none transition focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/15"
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-4 top-1/2 size-4.5 -translate-y-1/2 text-muted"
        />
      </div>
    </div>
  );
}

export default Select;
