import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Cookie, Croissant, Leaf, Milk, SearchX, Sparkles, X } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Button from "../components/Button.jsx";
import Chip from "../components/Chip.jsx";
import EmptyState from "../components/EmptyState.jsx";
import ProductCard, { ProductCardSkeleton } from "../components/ProductCard.jsx";
import Toast from "../components/Toast.jsx";

const HERO_TILES = [
  { label: "Fruits & veg", Icon: Leaf, color: "text-[#2f6b1f]" },
  { label: "Dairy & eggs", Icon: Milk, color: "text-[#1e6380]" },
  { label: "Bakery", Icon: Croissant, color: "text-[#9a5b00]" },
  { label: "Snacks", Icon: Cookie, color: "text-[#8a5800]" },
];

function Home() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  // message shows feedback after clicking "Add to Cart", like "Added!" or an error.
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  // Which product's "Add" button is busy, so only that one shows a spinner.
  const [addingId, setAddingId] = useState(null);
  // "all", or the _id of the category chip the user picked.
  const [activeCategory, setActiveCategory] = useState("all");

  const navigate = useNavigate();

  // The navbar search puts ?search=milk in the URL. We read it here.
  const [searchParams] = useSearchParams();
  const search = searchParams.get("search") || "";
  const isLoggedIn = Boolean(localStorage.getItem("token"));

  // When the search term changes, show the loading skeletons again and reset the chip filter.
  // (Done during render by remembering the last term, instead of inside the effect.)
  const [lastSearch, setLastSearch] = useState(search);
  if (search !== lastSearch) {
    setLastSearch(search);
    setLoading(true);
    setActiveCategory("all");
  }

  // Stable function (same on every render), so the Toast's timer isn't restarted on each render.
  const closeToast = useCallback(() => setMessage(""), []);

  // Runs when the page first loads, and again whenever the search term changes.
  useEffect(() => {
    axiosInstance
      // The backend's getProducts already supports ?search= (case-insensitive name match).
      .get("/product", { params: search ? { search } : {} })
      .then((res) => setProducts(res.data.products))
      .catch((err) => console.error("Failed to load products:", err))
      .finally(() => setLoading(false));
  }, [search]);

  const handleAddToCart = async (productId) => {
    setMessage("");
    setAddingId(productId);
    try {
      await axiosInstance.post("/cart", { productId, quantity: 1 });
      setMessageType("success");
      setMessage("Added to cart!");
    } catch (err) {
      if (err.response?.status === 401) {
        // No valid token: send them to Login instead of showing a confusing error.
        navigate("/login");
      } else {
        setMessageType("error");
        setMessage(err.response?.data?.message || "Could not add to cart.");
      }
    } finally {
      setAddingId(null);
    }
  };

  // Build the category chips from the products themselves:
  // each product comes back with its categories populated ({ _id, name }).
  const categories = [];
  products.forEach((product) => {
    (product.category || []).forEach((cat) => {
      if (cat?._id && !categories.some((c) => c._id === cat._id)) {
        categories.push(cat);
      }
    });
  });

  const visibleProducts =
    activeCategory === "all"
      ? products
      : products.filter((product) => (product.category || []).some((cat) => cat?._id === activeCategory));

  return (
    <div>
      {/* Hero banner: hidden while showing search results */}
      {!search && (
        <section className="relative mb-10 overflow-hidden rounded-[2rem] bg-linear-to-br from-brand-500 via-brand-600 to-brand-800 p-7 text-white shadow-[0_30px_60px_-30px_color-mix(in_oklab,var(--color-brand-900)_60%,transparent),inset_0_1px_0_rgb(255_255_255/0.25)] sm:p-12 animate-fade-up">
          <div aria-hidden="true" className="absolute -right-10 -top-32 size-96 rounded-full bg-lime-300/30 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-36 -left-16 size-80 rounded-full bg-emerald-200/25 blur-3xl" />

          <div className="relative flex flex-wrap items-center gap-10">
            <div className="flex-[1_1_420px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3.5 py-1.5 text-xs font-medium backdrop-blur-md">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Fresh stock every morning
              </span>
              <h1 className="mt-5 max-w-xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl sm:leading-[1.1]">
                Your weekly groceries, sorted in a few taps.
              </h1>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-brand-50">
                Fruits, dairy, bakery and pantry staples from stores near you, delivered to your door.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button href="#products" variant="light" size="lg">
                  Start shopping
                  <ArrowRight aria-hidden="true" />
                </Button>
                <Link
                  to={isLoggedIn ? "/orders" : "/register"}
                  className="inline-flex h-13 items-center rounded-2xl border border-white/35 bg-white/15 px-7 text-[15px] font-medium backdrop-blur-md transition hover:bg-white/25 active:translate-y-0.5"
                >
                  {isLoggedIn ? "My orders" : "Create an account"}
                </Link>
              </div>
            </div>

            <div className="grid flex-[0_1_340px] grid-cols-2 gap-3.5">
              {HERO_TILES.map(({ label, Icon, color }) => (
                <div
                  key={label}
                  className="flex flex-col gap-4 rounded-3xl border border-white/30 bg-white/15 p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:bg-white/20"
                >
                  <span className={`flex size-11 items-center justify-center rounded-2xl bg-white shadow-[0_3px_0_var(--color-brand-shade)] ${color}`}>
                    <Icon className="size-5.5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Category filter chips (only when there is more than one category to pick from) */}
      {!loading && categories.length > 1 && (
        <section className="mb-8 animate-fade-up">
          <h2 className="mb-3.5 text-lg font-bold tracking-tight">Shop by category</h2>
          <div className="flex flex-wrap gap-2.5 pb-1">
            <Chip active={activeCategory === "all"} onClick={() => setActiveCategory("all")}>
              All
            </Chip>
            {categories.map((cat) => (
              <Chip key={cat._id} active={activeCategory === cat._id} onClick={() => setActiveCategory(cat._id)}>
                {cat.name}
              </Chip>
            ))}
          </div>
        </section>
      )}

      <section id="products" className="scroll-mt-32">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              {search ? `Results for “${search}”` : "Fresh picks"}
            </h2>
            {!loading && (
              <p className="mt-0.5 text-sm text-muted">
                {visibleProducts.length} {visibleProducts.length === 1 ? "product" : "products"}
              </p>
            )}
          </div>
          {search && (
            <Button to="/" variant="glass" size="sm">
              <X aria-hidden="true" />
              Clear search
            </Button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }, (_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={search ? "No products match your search" : "No products yet"}
            text={search ? "Try a different word, like “milk” or “bread”." : "Products added and published by an admin will show up here."}
          >
            {search && <Button to="/">Show all products</Button>}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                adding={addingId === product._id}
                onAdd={() => handleAddToCart(product._id)}
              />
            ))}
          </div>
        )}
      </section>

      <Toast message={message} variant={messageType} onClose={closeToast} />
    </div>
  );
}

export default Home;
