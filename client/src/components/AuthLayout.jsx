import { Cookie, Croissant, Leaf, Milk } from "lucide-react";
import Logo from "./Logo.jsx";

const TILES = [
  { label: "Fruits & veg", Icon: Leaf, color: "text-[#2f6b1f]" },
  { label: "Dairy & eggs", Icon: Milk, color: "text-[#1e6380]" },
  { label: "Bakery", Icon: Croissant, color: "text-[#9a5b00]" },
  { label: "Snacks", Icon: Cookie, color: "text-[#8a5800]" },
];

// Shared frame for Login, Register, Forgot and Reset password:
// a green brand panel on the left (hidden on phones) and the form on the right.
function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="glass mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] md:grid-cols-2 animate-fade-up">
      <aside className="relative hidden flex-col justify-between gap-10 overflow-hidden bg-linear-to-br from-brand-500 via-brand-600 to-brand-800 p-10 text-white md:flex">
        <div aria-hidden="true" className="absolute -right-16 -top-24 size-72 rounded-full bg-lime-300/35 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-28 -left-20 size-72 rounded-full bg-emerald-200/25 blur-3xl" />

        <div className="relative">
          <Logo light />
        </div>

        <div className="relative">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">Groceries, sorted in a few taps.</h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-brand-50">
            Fresh fruits, dairy, bakery and pantry staples from stores near you.
          </p>
        </div>

        <div className="relative grid grid-cols-2 gap-3">
          {TILES.map(({ label, Icon, color }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-2xl border border-white/30 bg-white/15 p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] backdrop-blur-md"
            >
              <span className={`flex size-9 items-center justify-center rounded-xl bg-white shadow-[0_3px_0_var(--color-brand-shade)] ${color}`}>
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <span className="text-[13px] font-medium">{label}</span>
            </div>
          ))}
        </div>
      </aside>

      <section className="p-6 sm:p-10">
        <div className="mb-8 md:hidden">
          <Logo />
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
        <div className="mt-8">{children}</div>
        {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
      </section>
    </div>
  );
}

export default AuthLayout;
