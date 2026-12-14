import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Layers, Plus, Trash2 } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import AdminLayout from "../components/AdminLayout.jsx";
import Alert from "../components/Alert.jsx";
import Badge from "../components/Badge.jsx";
import Button from "../components/Button.jsx";
import Card from "../components/Card.jsx";
import IconButton from "../components/IconButton.jsx";
import Input from "../components/Input.jsx";
import Loader from "../components/Loader.jsx";
import Select from "../components/Select.jsx";

function AdminSubCategories() {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    axiosInstance
      .get("/user/me")
      .then((res) => {
        if (res.data.user.role === "admin") {
          setIsAdmin(true);
          loadCategories();
          loadSubCategories();
        } else {
          navigate("/");
        }
      })
      .catch(() => navigate("/login"))
      .finally(() => setChecking(false));
  }, []);

  const loadCategories = () => {
    axiosInstance.get("/category").then((res) => {
      setCategories(res.data.categories);
      // Default the dropdown to the first category, so the form is ready to submit immediately.
      if (res.data.categories.length > 0) {
        setCategoryId(res.data.categories[0]._id);
      }
    });
  };

  const loadSubCategories = () => {
    axiosInstance.get("/subcategory").then((res) => setSubCategories(res.data.subCategories));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!categoryId) {
      setError("Please create a category first.");
      return;
    }
    setLoading(true);
    try {
      // The backend expects an array of category ids. Wrap the single selected id in [ ].
      await axiosInstance.post("/subcategory", { name, category: [categoryId] });
      setName("");
      loadSubCategories();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create subcategory.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this subcategory?")) return;
    setError("");
    try {
      await axiosInstance.delete(`/subcategory/${id}`);
      loadSubCategories();
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete subcategory.");
    }
  };

  if (checking) return <Loader label="Checking access..." />;
  if (!isAdmin) return null;

  return (
    <AdminLayout title="Sub-categories" subtitle="Split each category into smaller groups, like Milk under Dairy.">
      <Alert className="mb-6">{error}</Alert>

      <div className="grid items-start gap-6 lg:grid-cols-[360px_1fr]">
        <Card className="animate-fade-up">
          <h2 className="text-lg font-bold">Add a sub-category</h2>
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <Input
              label="Sub-category name"
              placeholder="e.g. Milk"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <Select label="Parent category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </Select>

            <Button type="submit" fullWidth loading={loading}>
              {!loading && <Plus aria-hidden="true" />}
              {loading ? "Adding..." : "Add sub-category"}
            </Button>
          </form>
        </Card>

        <Card padded={false} className="animate-fade-up">
          <div className="flex items-center justify-between px-5 pt-5 sm:px-6 sm:pt-6">
            <h2 className="text-lg font-bold">Existing sub-categories</h2>
            <Badge variant="soft">{subCategories.length}</Badge>
          </div>

          {subCategories.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-muted">
              <Layers className="size-8 text-brand-300" aria-hidden="true" />
              No sub-categories yet.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-brand-100/80">
              {subCategories.map((sub) => (
                <li key={sub._id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                    <Layers className="size-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{sub.name}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {sub.category.map((c) => (
                        <Badge key={c._id} variant="neutral">
                          {c.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <IconButton label={`Delete ${sub.name}`} variant="danger" onClick={() => handleDelete(sub._id)}>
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

export default AdminSubCategories;
