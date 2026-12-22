import { Link, useLocation, useNavigate } from 'react-router';
import { useState } from 'react';
import { CartChanges } from '@/checkout/CartChanges';
import { billRules, categories, findCategory, minOrder, products } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { CartDrawer, CartItem, couponTerms, CouponRow, defaultPack, isSoldOut, type CartLine } from '@/zapkart';

/** Suggestions only appear when the goal is this close, in rupees. */
const NEAR = 100;

/** CartDrawer joined to the cart. One copy lives in StoreLayout and opens over every page. */
export function ShopCart() {
  const { bill, coupon, couponProblem, coupons, checkCoupon, lookupCoupon, setCoupon, store, location, lines, cartOpen, closeCart, limitOf, setQuantity, inStore, cartChanges, acceptChanges } = useShop();
  const { account, logInFor } = useAccount();
  const [asking, setAsking] = useState(false);
  // Stays after closing, so the pop-up keeps its words while it fades out
  const [changes, setChanges] = useState(cartChanges);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // One small extra that is enough to make delivery free. Nothing is suggested otherwise.
  const left = bill.toFreeDelivery;
  const suggestions: CartLine[] = left === 0 || left > NEAR ? [] : products
    .filter((p) => p.image && !lines.some((l) => l.product.id === p.id))
    .map(inStore)
    .filter((p) => !isSoldOut(p) && defaultPack(p).price >= left)
    .sort((a, b) => defaultPack(a).price - defaultPack(b).price)
    .slice(0, 2)
    .map((product) => ({ product, pack: defaultPack(product), quantity: 0 }));

  const row = (line: CartLine) => {
    const category = findCategory(line.product.categoryId) ?? categories[0];
    return (
      <CartItem
        key={`${line.product.id}-${line.pack.id}`}
        line={line}
        tint={category.tint}
        fallbackIcon={category.icon}
        max={limitOf(line.pack)}
        onQuantityChange={(n) => setQuantity(line.product, line.pack, n)}
        linkAs={Link}
        to={`/product/${line.product.id}`}
        onNavigate={closeCart}
      />
    );
  };

  // Guests log in first and then land on checkout
  const goOn = () => {
    closeCart();
    // Already there: the cart was opened from checkout
    if (pathname === '/checkout') return;
    if (account) navigate('/checkout');
    else logInFor('/checkout');
  };
  const accept = () => {
    const left = lines.filter((l) => !changes.some((c) => c.productId === l.product.id && c.packId === l.pack.id && c.price === undefined));
    acceptChanges();
    setAsking(false);
    // Still enough to order? Otherwise the cart says how much to add.
    if (left.reduce((n, l) => n + l.pack.price * l.quantity, 0) >= minOrder) goOn();
  };

  return (
    <>
    <CartDrawer
      open={cartOpen}
      onClose={closeCart}
      bill={bill}
      store={store}
      destination={location.label}
      freeDeliveryFrom={billRules.freeDeliveryFrom}
      deliveryFee={billRules.deliveryFee}
      suggestions={suggestions.map(row)}
      coupon={<CouponRow coupons={coupons} applied={coupon} problem={couponProblem} check={checkCoupon} lookup={lookupCoupon} terms={(c) => couponTerms(c, (id) => findCategory(id)?.name ?? id)} onChange={setCoupon} />}
      minOrder={minOrder}
      onCheckout={() => { if (cartChanges.length) { setChanges(cartChanges); setAsking(true); } else goOn(); }}
      onBrowse={() => {
        closeCart();
        navigate('/');
      }}
    >
      {lines.map(row)}
    </CartDrawer>
    <CartChanges changes={changes} open={asking} onClose={() => setAsking(false)} onAccept={accept} />
    </>
  );
}
