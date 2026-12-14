import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ShoppingCart, Trash2, Truck } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import EmptyState from "../components/EmptyState.jsx";
import IconButton from "../components/IconButton.jsx";
import Loader from "../components/Loader.jsx";
import PageHeader from "../components/PageHeader.jsx";
import ProductThumb from "../components/ProductThumb.jsx";
import QuantityStepper from "../components/QuantityStepper.jsx";

function Cart() {
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // Pulled out as its own function, so we can call it again after any change.
  const loadCart = () => {
    axiosInstance
      .get("/cart")
      .then((res) => setCartItems(res.data.cartItems))
      .catch((err) => {
        if (err.response?.status === 401) {
          navigate("/login");
        } else {
          console.error("Failed to load cart:", err);
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCart();
  }, []);

  // Sends the new quantity to the backend, then reloads the cart to show the result.
  const handleQuantityChange = async (cartItemId, newQuantity) => {
    if (newQuantity < 1) return; // The backend already rejects this, but we stop it earlier too.
    try {
      await axiosInstance.put(`/cart/${cartItemId}`, { quantity: newQuantity });
      loadCart();
    } catch (err) {
      console.error("Failed to update quantity:", err);
    }
  };

  const handleRemove = async (cartItemId) => {
    try {
      await axiosInstance.delete(`/cart/${cartItemId}`);
      loadCart();
    } catch (err) {
      console.error("Failed to remove item:", err);
    }
  };

  // A product deleted by an admin comes back as null. Skip those rows instead of crashing.
  const validItems = cartItems.filter((item) => item.productId);

  // Adds up price * quantity for every item, to show one total.
  const total = validItems.reduce((sum, item) => {
    const price = item.productId.discounted_price || item.productId.price;
    return sum + price * item.quantity;
  }, 0);

  // For the summary: the full price before discounts, and how many units in total.
  const fullPriceTotal = validItems.reduce((sum, item) => sum + item.productId.price * item.quantity, 0);
  const savings = fullPriceTotal - total;
  const itemCount = validItems.reduce((sum, item) => sum + item.quantity, 0);

  if (loading) {
    return <Loader label="Loading your cart..." />;
  }

  return (
    <div>
      <PageHeader
        eyebrow="Cart"
        title="Your cart"
        subtitle={
          validItems.length > 0
            ? `${itemCount} ${itemCount === 1 ? "item" : "items"} ready for checkout`
            : undefined
        }
      />

      {validItems.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          text="Add a few items from the shop and they will show up here."
        >
          <Button to="/">Browse products</Button>
        </EmptyState>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          <Card padded={false} className="divide-y divide-brand-100/80 animate-fade-up">
            {validItems.map((item) => {
              const product = item.productId;
              const price = product.discounted_price || product.price;

              return (
                <div key={item._id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
                  <ProductThumb name={product.name} image={product.image?.[0]} className="size-16 rounded-2xl" />

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{product.name}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {product.unit ? `${product.unit} · ` : ""}₹{price} each
                    </p>
                  </div>

                  <div className="flex w-full items-center justify-between gap-4 sm:w-auto">
                    <QuantityStepper
                      size="sm"
                      value={item.quantity}
                      onDecrease={() => handleQuantityChange(item._id, item.quantity - 1)}
                      onIncrease={() => handleQuantityChange(item._id, item.quantity + 1)}
                    />
                    <p className="w-20 text-right font-bold tabular-nums">₹{price * item.quantity}</p>
                    <IconButton label={`Remove ${product.name}`} variant="danger" onClick={() => handleRemove(item._id)}>
                      <Trash2 />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="animate-fade-up lg:sticky lg:top-32">
            <h2 className="text-lg font-bold">Order summary</h2>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Items ({itemCount})</dt>
                <dd className="font-medium tabular-nums">₹{fullPriceTotal}</dd>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-success">
                  <dt>Discount</dt>
                  <dd className="font-medium tabular-nums">− ₹{savings}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-muted">Delivery</dt>
                <dd className="font-medium text-success">Free</dd>
              </div>
            </dl>

            <div className="my-5 border-t border-dashed border-brand-200" />

            <div className="flex items-baseline justify-between">
              <span className="font-semibold">Total</span>
              <span className="text-2xl font-bold tabular-nums">₹{total}</span>
            </div>

            {savings > 0 && (
              <p className="mt-3 rounded-xl bg-success/10 px-3 py-2 text-center text-xs font-medium text-success">
                You save ₹{savings} on this order
              </p>
            )}

            <Button fullWidth size="lg" className="mt-5" onClick={() => navigate("/checkout")}>
              Proceed to checkout
              <ArrowRight aria-hidden="true" />
            </Button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted">
              <Truck className="size-3.5" aria-hidden="true" />
              You'll pick a delivery address next
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}

export default Cart;
