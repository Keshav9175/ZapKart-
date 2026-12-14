import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import AdminLayout from "../components/AdminLayout.jsx";
import Alert from "../components/Alert.jsx";
import Badge from "../components/Badge.jsx";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import IconButton from "../components/IconButton.jsx";
import Input from "../components/Input.jsx";
import Loader from "../components/Loader.jsx";
import ProductThumb from "../components/ProductThumb.jsx";

function AdminCategories() {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [categories, setCategories] = useState([]);
  const [name, setName] = useState("");
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  // First, confirm this user is an admin before showing anything admin-related.
  useEffect(() => {
    axiosInstance
      .get("/user/me")
      .then((res) => {
        if (res.data.user.role === "admin") {
          setIsAdmin(true);
          loadCategories();
        } else {
          // Logged in, but not an admin: send them away quietly, no error shown.
          navigate("/");
        }
      })
      .catch(() => navigate("/login"))
      .finally(() => setChecking(false));
  }, []);

  const loadCategories = () => {
    axiosInstance.get("/category").then((res) => setCategories(res.data.categories));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await axiosInstance.post("/category", { name, image });
      setName("");
      setImage("");
      loadCategories();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create category.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this category?")) return;
    setError("");
    try {
      await axiosInstance.delete(`/category/${id}`);
      loadCategories();
    } catch (err) {
      // e.g. "Cannot delete: sub-categories still use this category" from the backend.
      setError(err.response?.data?.message || "Could not delete category.");
    }
  };

  if (checking) return <Loader label="Checking access..." />;
  if (!isAdmin) return null; // Already redirected in this case.

  return (
    <AdminLayout title="Categories" subtitle="Group products so shoppers can find them faster.">
      <Alert className="mb-6">{error}</Alert>

      <div className="grid items-start gap-6 lg:grid-cols-[360px_1fr]">
        <Card className="animate-fade-up">
          <h2 className="text-lg font-bold">Add a category</h2>
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <Input
              label="Category name"
              placeholder="e.g. Dairy & eggs"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="Image URL"
              hint="Optional"
              placeholder="https://..."
              value={image}
              onChange={(e) => setImage(e.target.value)}
            />
            <Button type="submit" fullWidth loading={loading}>
              {!loading && <Plus aria-hidden="true" />}
              {loading ? "Adding..." : "Add category"}
            </Button>
          </form>
        </Card>

        <Card padded={false} className="animate-fade-up">
          <div className="flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
            <h2 className="text-lg font-bold">Existing categories</h2>
            <Badge variant="soft">{categories.length}</Badge>
          </div>

          {categories.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-muted">
              <LayoutGrid className="size-8 text-brand-300" aria-hidden="true" />
              No categories yet. Add your first one.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-brand-100/80">
              {categories.map((cat) => (
                <li key={cat._id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                  <ProductThumb name={cat.name} image={cat.image} className="size-10 rounded-xl" letterClass="text-base" />
                  <span className="min-w-0 flex-1 truncate font-medium">{cat.name}</span>
                  <IconButton label={`Delete ${cat.name}`} variant="danger" onClick={() => handleDelete(cat._id)}>
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}

export default AdminCategories;
