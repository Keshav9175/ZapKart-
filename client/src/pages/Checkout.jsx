import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, PackageCheck, Plus } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Alert from "../components/Alert.jsx";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import Input from "../components/Input.jsx";
import Loader from "../components/Loader.jsx";
import PageHeader from "../components/PageHeader.jsx";

function Checkout() {
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");

  // New-address form fields.
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");

  const navigate = useNavigate();

  const loadAddresses = () => {
    axiosInstance
      .get("/address")
      .then((res) => {
        setAddresses(res.data.addresses);
        // Auto-select the first address, if one exists, so the user doesn't have to click it.
        if (res.data.addresses.length > 0) {
          setSelectedAddressId(res.data.addresses[0]._id);
        }
      })
      .catch((err) => {
        if (err.response?.status === 401) navigate("/login");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAddresses();
  }, []);

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      await axiosInstance.post("/address", { address_line: addressLine, city, pincode });
      setAddressLine("");
      setCity("");
      setPincode("");
      loadAddresses(); // Refresh the list so the new address shows up and gets selected.
    } catch (err) {
      setError(err.response?.data?.message || "Could not save address.");
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      setError("Please choose or add a delivery address.");
      return;
    }
    setPlacing(true);
    setError("");
    try {
      const res = await axiosInstance.post("/order", { addressId: selectedAddressId });
      // The cart is now empty on the backend. We don't need to re-check it here,
      // we just move on to the Orders page, which fetches its own fresh data.
      navigate("/orders", { state: { orderId: res.data.orderId } });
    } catch (err) {
      setError(err.response?.data?.message || "Could not place order.");
    } finally {
      setPlacing(false);
    }
  };

  if (loading) return <Loader label="Loading your addresses..." />;

  const selectedAddress = addresses.find((addr) => addr._id === selectedAddressId);

  return (
    <div>
      <PageHeader eyebrow="Checkout" title="Where should we deliver?" subtitle="Pick a saved address or add a new one." />

      <Alert className="mb-6">{error}</Alert>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Card className="animate-fade-up">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <MapPin className="size-5 text-brand-600" aria-hidden="true" />
              Delivery address
            </h2>

            {addresses.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No saved address yet. Add one below.</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {addresses.map((addr) => (
                  // has-checked: styles the whole card when the radio inside it is selected.
                  <label
                    key={addr._id}
                    className="flex cursor-pointer items-start gap-3 rounded-2xl border-[1.5px] border-brand-line bg-white/60 p-4 transition hover:border-brand-300 has-checked:border-brand-500 has-checked:bg-brand-50/80 has-checked:ring-4 has-checked:ring-brand-500/15"
                  >
                    <input
                      type="radio"
                      name="address"
                      checked={selectedAddressId === addr._id}
                      onChange={() => setSelectedAddressId(addr._id)}
                      className="mt-1 size-4 shrink-0 accent-brand-600"
                    />
                    <span className="text-sm">
                      <span className="block font-semibold">{addr.address_line}</span>
                      <span className="text-muted">
                        {addr.city} - {addr.pincode}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </Card>

          <Card className="animate-fade-up">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Plus className="size-5 text-brand-600" aria-hidden="true" />
              Add a new address
            </h2>

            <form onSubmit={handleAddAddress} className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input
                label="Address line"
                placeholder="House no., street, area"
                value={addressLine}
                onChange={(e) => setAddressLine(e.target.value)}
                required
                className="sm:col-span-2"
              />
              <Input label="City" placeholder="e.g. Pune" value={city} onChange={(e) => setCity(e.target.value)} required />
              <Input
                label="Pincode"
                placeholder="e.g. 411001"
                inputMode="numeric"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                required
              />
              <div className="sm:col-span-2">
                <Button type="submit" variant="soft">
                  Save address
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <Card className="animate-fade-up lg:sticky lg:top-32">
          <h2 className="text-lg font-bold">Place your order</h2>

          <div className="mt-4 rounded-2xl border border-white/80 bg-white/55 p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Delivering to</p>
            {selectedAddress ? (
              <p className="mt-1.5 font-medium">
                {selectedAddress.address_line}, {selectedAddress.city} - {selectedAddress.pincode}
              </p>
            ) : (
              <p className="mt-1.5 text-muted">No address selected yet</p>
            )}
          </div>

          <Button fullWidth size="lg" className="mt-5" loading={placing} onClick={handlePlaceOrder}>
            {!placing && <PackageCheck aria-hidden="true" />}
            {placing ? "Placing order..." : "Place order"}
          </Button>

          <Link
            to="/cart"
            className="mt-4 flex items-center justify-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to cart
          </Link>
        </Card>
      </div>
    </div>
  );
}

export default Checkout;
