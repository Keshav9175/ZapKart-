import { mapTools } from '@/api/places';
import { searchPlaces, storeFor } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { fullName, LocationPicker } from '@/zapkart';
import { ShopCart } from './ShopCart';

/** The cart and address pop-ups. Log in has its own page. Shared by the shop pages and checkout. */
export function ShopDialogs() {
  const shop = useShop();
  const { account, openLogIn, saveAddress } = useAccount();
  const user = account?.user;
  // The default address comes first
  const saved = [...(account?.addresses ?? [])].sort((a, b) => Number(b.id === account?.defaultId) - Number(a.id === account?.defaultId));
  return (
    <>
      <ShopCart />
      <LocationPicker
        open={shop.locationOpen}
        onClose={shop.closeLocation}
        addresses={saved}
        search={searchPlaces}
        tools={mapTools}
        current={shop.location}
        storeFor={storeFor}
        missingAt={shop.missingAt}
        onChange={shop.changeLocation}
        onSave={user ? saveAddress : undefined}
        person={user && { name: fullName(user), phone: user.phone }}
        onLogIn={user ? undefined : () => openLogIn()}
      />
    </>
  );
}
