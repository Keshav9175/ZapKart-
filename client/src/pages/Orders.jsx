import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Calendar, MapPin, Package, Receipt } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Alert from "../components/Alert.jsx";
import Badge from "../components/Badge.jsx";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Loader from "../components/Loader.jsx";
import PageHeader from "../components/PageHeader.jsx";
import ProductThumb from "../components/ProductThumb.jsx";

// "CASH ON DELIVERY" -> "Cash on delivery"
const formatStatus = (status) => {
  if (!status) return "Pending";
  const lower = status.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

// Pick a badge colour for the payment status.
const statusVariant = (status = "") => {
  const lower = status.toLowerCase();
  if (lower.includes("fail")) return "danger";
  if (lower === "paid" || lower.includes("success")) return "success";
  if (lower.includes("cash")) return "soft";
  return "warning";
};

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  // Checkout sends us here with { orderId } in the navigation state, right after placing an order.
  const location = useLocation();
  const justPlacedId = location.state?.orderId;

  useEffect(() => {
    axiosInstance
      .get("/order")
      .then((res) => setOrders(res.data.orders))
      .catch((err) => {
        if (err.response?.status === 401) navigate("/login");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader label="Loading your orders..." />;

  // Group the flat list into { orderId: { orderId, createdAt, deliveryAddress, items: [...] } }
  // {} is the starting value: an empty object we add groups into, one order document at a time.
  const grouped = orders.reduce((groups, order) => {
    if (!groups[order.orderId]) {
      groups[order.orderId] = {
        orderId: order.orderId,
        createdAt: order.createdAt,
        paymentStatus: order.paymentStatus,
        deliveryAddress: order.deliveryAddress,
        items: [],
        total: 0,
      };
    }
    groups[order.orderId].items.push(order);
    groups[order.orderId].total += order.totalAmt;
    return groups;
  }, {});

  // Object.values turns { "ORD-1": {...}, "ORD-2": {...} } into an array we can .map() over.
  const groupedOrders = Object.values(grouped);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Your orders"
        subtitle={
          groupedOrders.length > 0
            ? `${groupedOrders.length} ${groupedOrders.length === 1 ? "order" : "orders"} so far`
            : undefined
        }
      />

      {justPlacedId && (
        <Alert variant="success" className="mb-6">
          Order placed! Your order ID is <span className="font-semibold">{justPlacedId}</span>.
        </Alert>
      )}

      {groupedOrders.length === 0 ? (
        <EmptyState icon={Package} title="No orders yet" text="When you place an order, it will show up here.">
          <Button to="/">Start shopping</Button>
        </EmptyState>
      ) : (
        <div className="space-y-5">
          {groupedOrders.map((order) => (
            <Card
              key={order.orderId}
              className={`animate-fade-up ${order.orderId === justPlacedId ? "ring-2 ring-brand-400/70" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-linear-to-br from-brand-400 to-brand-600 text-white shadow-[0_3px_0_var(--color-brand-800),inset_0_1px_0_rgb(255_255_255/0.4)]">
                    <Receipt className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold">{order.orderId}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted">
                      <Calendar className="size-3.5" aria-hidden="true" />
                      {formatDate(order.createdAt)}
                    </p>
                  </div>
                </div>
                <Badge variant={statusVariant(order.paymentStatus)}>{formatStatus(order.paymentStatus)}</Badge>
              </div>

              {order.deliveryAddress && (
                <p className="mt-4 flex items-start gap-2 text-sm text-muted">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Delivering to {order.deliveryAddress.address_line}, {order.deliveryAddress.city}
                </p>
              )}

              <ul className="mt-4 divide-y divide-brand-100/80 rounded-2xl border border-white/80 bg-white/50">
                {order.items.map((item) => (
                  <li key={item._id} className="flex items-center gap-3 px-4 py-3 text-sm">
                    <ProductThumb
                      name={item.product_details?.name}
                      image={item.product_details?.image?.[0]}
                      className="size-10 rounded-xl"
                      letterClass="text-base"
                    />
                    <span className="min-w-0 flex-1 truncate">{item.product_details?.name}</span>
                    <span className="font-semibold tabular-nums">₹{item.totalAmt}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex items-center justify-between">
                <span className="text-sm text-muted">
                  {order.items.length} {order.items.length === 1 ? "item" : "items"}
                </span>
                <span className="text-sm">
                  Order total <span className="ml-1 text-lg font-bold tabular-nums">₹{order.total}</span>
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default Orders;
