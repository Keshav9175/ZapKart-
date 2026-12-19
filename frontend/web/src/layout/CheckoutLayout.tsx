import { useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { useShop } from '@/state/shop-context';
import { CheckoutHeader } from '@/zapkart';
import { ShopDialogs } from './ShopDialogs';

/** Around checkout: a simple header, no search, aisles or footer. */
export function CheckoutLayout() {
  const { openCart } = useShop();
  const { key } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { window.scrollTo(0, 0); }, []);
  // The cart opens over the page the shopper came from
  const back = () => { if (key === 'default') navigate('/'); else navigate(-1); openCart(); };
  return (
    <div className="mn-checkout-page">
      <CheckoutHeader linkAs={Link} onBack={back} />
      <main id="main" tabIndex={-1} className="outline-none"><Outlet /></main>
      <ShopDialogs />
    </div>
  );
}
