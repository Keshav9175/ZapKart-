import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { LayoutGrid, LogIn, LogOut, Menu, Package, Search, ShoppingCart, Store, User, UserPlus, X } from "lucide-react";
import Button from "./Button.jsx";
import IconButton from "./IconButton.jsx";
import Logo from "./Logo.jsx";

// The floating glass bar at the top of every page.
// App.jsx still owns the login logic: it passes isLoggedIn and onLogout down as props.
function Navbar({ isLoggedIn, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const urlSearch = searchParams.get("search") || "";

  // What the user is typing in the search box.
  const [query, setQuery] = useState(urlSearch);
  // Whether the mobile menu is open.
  const [menuOpen, setMenuOpen] = useState(false);

  // Keep the box in sync with the URL (e.g. after "Clear search" on Home).
  // We remember the last URL value and reset the box when it changes, during render.
  const [lastUrlSearch, setLastUrlSearch] = useState(urlSearch);
  if (urlSearch !== lastUrlSearch) {
    setLastUrlSearch(urlSearch);
    setQuery(urlSearch);
  }

  const handleSearch = (e) => {
    e.preventDefault();
    const term = query.trim();
    setMenuOpen(false);
    // Home reads ?search= from the URL and asks the backend for matching products.
    navigate(term ? `/?search=${encodeURIComponent(term)}` : "/");
  };

  const isAdminPage = location.pathname.startsWith("/admin");

  // NavLink passes { isActive } so the current page's link is highlighted.
  const linkClass = ({ isActive }) =>
    `flex h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-medium transition ${
      isActive ? "bg-brand-100/80 text-brand-700" : "text-ink hover:bg-white/70 hover:text-brand-700"
    }`;

  return (
    // Same max width and side padding as <main> in App.jsx, so the bar lines up with the page content.
    <header className="sticky top-0 z-40 mx-auto w-full max-w-6xl px-3 pt-3 sm:px-6">
      <div className="glass rounded-3xl px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
          <Logo />

          {/* Search: its own full-width row on phones, fills the middle on bigger screens */}
          <form onSubmit={handleSearch} role="search" className="order-last w-full md:order-none md:mx-2 md:w-auto md:flex-1">
            <label className="flex h-11 items-center gap-2.5 rounded-full border border-brand-200/80 bg-white/75 px-4 text-muted shadow-[inset_0_2px_4px_rgb(0_0_0/0.04)] transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15">
              <Search className="size-4.5 shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for milk, bread, fruits..."
                aria-label="Search products"
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted/80"
              />
            </label>
          </form>

          <nav className="ml-auto flex items-center gap-1 md:ml-0">
            {/* Desktop links */}
            <div className="hidden items-center gap-1 md:flex">
              {isLoggedIn && (
                <NavLink to="/orders" className={linkClass}>
                  <Package className="size-4.5" aria-hidden="true" />
                  Orders
                </NavLink>
              )}
              {isLoggedIn && (
                <Link to="/admin/categories" className={linkClass({ isActive: isAdminPage })}>
                  <LayoutGrid className="size-4.5" aria-hidden="true" />
                  Admin
                </Link>
              )}
              {isLoggedIn ? (
                <>
                  <NavLink
                    to="/profile"
                    aria-label="Profile"
                    title="Profile"
                    className={({ isActive }) =>
                      `flex size-11 items-center justify-center rounded-xl transition ${
                        isActive ? "bg-brand-100/80 text-brand-700" : "text-ink hover:bg-white/70 hover:text-brand-700"
                      }`
                    }
                  >
                    <User className="size-5" aria-hidden="true" />
                  </NavLink>
                  <IconButton label="Log out" onClick={onLogout} className="size-11">
                    <LogOut />
                  </IconButton>
                </>
              ) : (
                <>
                  <NavLink to="/login" className={linkClass}>
                    Log in
                  </NavLink>
                  <Button to="/register" variant="glass">
                    Sign up
                  </Button>
                </>
              )}
            </div>

            <Button to="/cart" aria-label="Cart" className="ml-1">
              <ShoppingCart aria-hidden="true" />
              <span className="hidden sm:inline">Cart</span>
            </Button>

            {/* Mobile menu toggle */}
            <IconButton
              label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              className="size-11 text-ink md:hidden"
            >
              {menuOpen ? <X /> : <Menu />}
            </IconButton>
          </nav>
        </div>

        {/* Mobile menu panel. Clicking any link inside it closes the menu (the click bubbles up to this div). */}
        {menuOpen && (
          <div
            onClick={() => setMenuOpen(false)}
            className="mt-2.5 flex flex-col gap-1 border-t border-brand-200/60 pt-2.5 md:hidden animate-fade-up"
          >
            <NavLink to="/" end className={linkClass}>
              <Store className="size-4.5" aria-hidden="true" /> Shop
            </NavLink>
            {isLoggedIn ? (
              <>
                <NavLink to="/orders" className={linkClass}>
                  <Package className="size-4.5" aria-hidden="true" /> Orders
                </NavLink>
                <NavLink to="/profile" className={linkClass}>
                  <User className="size-4.5" aria-hidden="true" /> Profile
                </NavLink>
                <Link to="/admin/categories" className={linkClass({ isActive: isAdminPage })}>
                  <LayoutGrid className="size-4.5" aria-hidden="true" /> Admin
                </Link>
                <button type="button" onClick={onLogout} className={`${linkClass({ isActive: false })} cursor-pointer`}>
                  <LogOut className="size-4.5" aria-hidden="true" /> Log out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={linkClass}>
                  <LogIn className="size-4.5" aria-hidden="true" /> Log in
                </NavLink>
                <NavLink to="/register" className={linkClass}>
                  <UserPlus className="size-4.5" aria-hidden="true" /> Sign up
                </NavLink>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

export default Navbar;
