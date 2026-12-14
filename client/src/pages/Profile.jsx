import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BadgeCheck, Mail, Package, Phone, ShieldCheck, ShoppingCart } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Badge from "../components/Badge.jsx";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import Loader from "../components/Loader.jsx";

// "Ajay Kumar" -> "AK"
const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

function Profile() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    axiosInstance
      .get("/user/me")
      .then((res) => setUser(res.data.user))
      .catch((err) => {
        if (err.response?.status === 401) navigate("/login");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loader label="Loading your profile..." />;
  if (!user) return null; // We already redirected to /login in this case.

  // "admin" -> "Admin"
  const roleLabel = user.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : "User";

  const details = [
    { label: "Email", value: user.email, Icon: Mail },
    { label: "Mobile", value: user.mobile || "Not added", Icon: Phone },
    { label: "Role", value: roleLabel, Icon: ShieldCheck },
    { label: "Email verified", value: user.emailverified ? "Yes" : "No", Icon: BadgeCheck },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <Card padded={false} className="overflow-hidden animate-fade-up">
        {/* Purple cover */}
        <div className="relative h-32 overflow-hidden bg-linear-to-br from-brand-500 via-brand-600 to-brand-800">
          <div aria-hidden="true" className="absolute -right-10 -top-20 size-60 rounded-full bg-lime-300/35 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-24 left-10 size-52 rounded-full bg-emerald-200/25 blur-3xl" />
        </div>

        <div className="px-5 pb-6 sm:px-8 sm:pb-8">
          {/* relative: puts this row above the cover, so the avatar overlaps it instead of hiding behind it */}
          <div className="relative -mt-11 flex flex-wrap items-end justify-between gap-4">
            <span className="flex size-22 items-center justify-center rounded-3xl border-4 border-white bg-linear-to-br from-brand-50 to-brand-100 text-2xl font-bold text-brand-700 shadow-[0_5px_0_var(--color-brand-300),0_18px_30px_-14px_var(--color-brand-shade)]">
              {getInitials(user.name)}
            </span>
            <div className="flex gap-2">
              <Badge variant={user.role === "admin" ? "brand" : "soft"}>{roleLabel}</Badge>
              <Badge variant={user.emailverified ? "success" : "warning"}>
                {user.emailverified ? "Verified" : "Not verified"}
              </Badge>
            </div>
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight">{user.name}</h1>
          <p className="text-sm text-muted">{user.email}</p>

          <dl className="mt-6 grid gap-3 sm:grid-cols-2">
            {details.map(({ label, value, Icon }) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/55 p-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="truncate text-sm font-semibold">{value}</dd>
                </div>
              </div>
            ))}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button to="/orders" variant="soft">
              <Package aria-hidden="true" />
              My orders
            </Button>
            <Button to="/cart" variant="glass">
              <ShoppingCart aria-hidden="true" />
              Go to cart
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default Profile;
