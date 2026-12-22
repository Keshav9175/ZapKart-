import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { mapTools } from '@/api/places';
import { searchPlaces, storeFor } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { AccountPage, AddressRow, Art, Button, ConfirmDialog, EmptyState, fullName, LocationPicker, useToast, type DeliveryLocation } from '@/zapkart';

export function AddressesPage() {
  const { account, saveAddress, deleteAddress, setDefaultAddress } = useAccount();
  const { location, missingAt } = useShop();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DeliveryLocation>();
  const [deleting, setDeleting] = useState(false);
  // Stays after closing, so the pop-up keeps its words while it fades out
  const [asked, setAsked] = useState<DeliveryLocation>();
  if (!account) return null;
  const { addresses, defaultId, user } = account;
  const start = (address?: DeliveryLocation) => { setEditing(address); setOpen(true); };
  const add = <Button variant="primary" icon={Plus} onClick={() => start()} aria-label="Add address">Add<span className="mn-wide-only">address</span></Button>;
  const sorted = [...addresses].sort((a, b) => Number(b.id === defaultId) - Number(a.id === defaultId));

  return (
    <AccountPage title="Saved addresses" linkAs={Link} backTo="/account" action={addresses.length > 0 && add}>
      {addresses.length === 0 ? (
        <EmptyState art={<Art name="no-address" />} title="No saved addresses" actions={add} />
      ) : (
        <ul className="mn-rows">
          {sorted.map((a) => (
            <AddressRow
              key={a.id}
              address={a}
              isDefault={a.id === defaultId}
              current={a.id === location.id}
              notServed={!storeFor(a.pincode)}
              onEdit={() => start(a)}
              onDefault={() => { setDefaultAddress(a.id).then(() => toast({ title: `${a.label} is now your default address` }), () => undefined); }}
              onDelete={() => { setAsked(a); setDeleting(true); }}
            />
          ))}
        </ul>
      )}
      <LocationPicker
        purpose="save"
        open={open}
        editing={editing}
        onClose={() => setOpen(false)}
        addresses={addresses}
        current={location}
        storeFor={storeFor}
        search={searchPlaces}
        tools={mapTools}
        // Only the address we deliver to now can change what is in the cart
        missingAt={(store) => (editing?.id === location.id ? missingAt(store) : [])}
        onChange={() => undefined}
        // A failed save shows its own toast and takes the address back off
        onSave={(address) => { void saveAddress(address).then((ok) => { if (ok) toast({ title: 'Address saved' }); }); }}
        person={{ name: fullName(user), phone: user.phone }}
      />
      <ConfirmDialog
        open={deleting} onClose={() => setDeleting(false)} icon={Trash2} title={`Delete ${asked?.label ?? ''}?`}
        text={asked?.id === location.id ? 'We are delivering here now. You will need to choose another address before you order.' : asked?.line}
        confirm="Delete address" onConfirm={() => { if (asked) deleteAddress(asked.id).then(() => toast({ title: 'Address deleted' }), () => undefined); }}
      />
    </AccountPage>
  );
}
