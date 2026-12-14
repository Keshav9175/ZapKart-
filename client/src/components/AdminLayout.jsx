import { NavLink } from "react-router-dom";
import { Layers, LayoutGrid, Package } from "lucide-react";
import PageHeader from "./PageHeader.jsx";

const TABS = [
  { to: "/admin/categories", label: "Categories", Icon: LayoutGrid },
  { to: "/admin/subcategories", label: "Sub-categories", Icon: Layers },
  { to: "/admin/products", label: "Products", Icon: Package },
];

// Frame for the three admin pages: title + tabs to switch between them.
// Each admin page still does its own "is this user an admin?" check.
function AdminLayout({ title, subtitle, children }) {
  return (
    <div>
      <PageHeader eyebrow="Admin" title={title} subtitle={subtitle} />

      <nav className="glass mb-6 inline-flex max-w-full flex-wrap gap-1 rounded-2xl p-1.5 animate-fade-up">
        {TABS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-medium transition ${
                isActive
                  ? "bg-linear-to-b from-brand-500 to-brand-600 text-white shadow-[0_3px_0_var(--color-brand-800)]"
                  : "text-ink hover:bg-white/80 hover:text-brand-700"
              }`
            }
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>

      {children}
    </div>
  );
}

export default AdminLayout;
