import { Link } from "react-router-dom";
import { ShoppingBag } from "lucide-react";

// The brand mark: a raised green tile + the name. "light" = white text, for green backgrounds.
function Logo({ light = false }) {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5">
      <span
        className={`flex size-10 items-center justify-center rounded-xl ${
          light
            ? "bg-white text-brand-600 shadow-[0_3px_0_var(--color-brand-shade)]"
            : "bg-linear-to-br from-brand-400 to-brand-600 text-white shadow-[0_3px_0_var(--color-brand-800),inset_0_1px_0_rgb(255_255_255/0.4)]"
        }`}
      >
        <ShoppingBag className="size-5" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className={`text-xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>jamun</span>
    </Link>
  );
}

export default Logo;
