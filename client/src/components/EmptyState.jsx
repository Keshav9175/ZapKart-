import { ShoppingBag } from "lucide-react";
import Card from "./Card.jsx";

// Shown when a list has nothing in it (empty cart, no orders, no search results).
// children = an optional action, usually a <Button>.
function EmptyState({ icon: Icon = ShoppingBag, title, text, children }) {
  return (
    <Card className="flex flex-col items-center py-14 text-center animate-fade-up">
      <span className="flex size-17 items-center justify-center rounded-[22px] bg-linear-to-br from-brand-400 to-brand-600 text-white shadow-[0_5px_0_var(--color-brand-800),0_18px_30px_-12px_var(--color-brand-glow),inset_0_1px_0_rgb(255_255_255/0.4)]">
        <Icon aria-hidden="true" className="size-8" strokeWidth={1.8} />
      </span>
      <h2 className="mt-6 text-lg font-bold">{title}</h2>
      {text && <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">{text}</p>}
      {children && <div className="mt-6">{children}</div>}
    </Card>
  );
}

export default EmptyState;
