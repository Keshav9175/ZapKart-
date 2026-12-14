import { Routes, Route, useNavigate } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Cart from "./pages/Cart.jsx";
import Checkout from "./pages/Checkout.jsx";
import Orders from "./pages/Orders.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import Profile from "./pages/Profile.jsx";
import AdminCategories from "./pages/AdminCategories.jsx";
import AdminSubCategories from "./pages/AdminSubCategories.jsx";
import AdminProducts from "./pages/AdminProducts.jsx";

// Worked out once when the app loads, not on every render.
const CURRENT_YEAR = new Date().getFullYear();

function App() {
  const navigate = useNavigate();

  // Reading localStorage directly here means the nav updates whenever App re-renders,
  // which happens on every navigate() call (login, logout, checkout all do this).
  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const handleLogout = () => {
    // No backend call needed: our JWT login has no server-side session to clear.
    // Removing the token here is enough, since every protected request needs it.
    localStorage.removeItem("token");
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* The navbar gets the login state and the logout function as props */}
      <Navbar isLoggedIn={isLoggedIn} onLogout={handleLogout} />

      {/* Every page renders inside this centred column */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin/categories" element={<AdminCategories />} />
          <Route path="/admin/subcategories" element={<AdminSubCategories />} />
          <Route path="/admin/products" element={<AdminProducts />} />
        </Routes>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-200/60 pt-6 text-xs text-muted">
          <span>© {CURRENT_YEAR} jamun · Fresh groceries, delivered.</span>
          <span>Built with React, Express and MongoDB</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
