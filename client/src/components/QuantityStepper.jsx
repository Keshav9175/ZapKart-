import { Minus, Plus } from "lucide-react";

// The green "− 2 +" control. It only displays the number and reports clicks;
// the page decides what a click does (e.g. Cart calls the backend).
function QuantityStepper({ value, onDecrease, onIncrease, min = 1, size = "md" }) {
  const height = size === "sm" ? "h-9" : "h-11";
  const width = size === "sm" ? "w-8" : "w-10";
  const buttonClasses = `flex ${height} ${width} cursor-pointer items-center justify-center transition hover:bg-white/15 active:scale-85 disabled:cursor-not-allowed disabled:opacity-40`;

  return (
    <div
      className={`inline-flex ${height} items-center rounded-2xl bg-linear-to-b from-brand-500 to-brand-600 text-white shadow-[0_4px_0_var(--color-brand-800),inset_0_1px_0_rgb(255_255_255/0.35)]`}
    >
      <button
        type="button"
        onClick={onDecrease}
        disabled={value <= min}
        aria-label="Decrease quantity"
        className={`${buttonClasses} rounded-l-2xl`}
      >
        <Minus className="size-4" strokeWidth={2.5} />
      </button>

      <span className="min-w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>

      <button
        type="button"
        onClick={onIncrease}
        aria-label="Increase quantity"
        className={`${buttonClasses} rounded-r-2xl`}
      >
        <Plus className="size-4" strokeWidth={2.5} />
      </button>
    </div>
  );
}

export default QuantityStepper;
