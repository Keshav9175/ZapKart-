import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Package, Plus, Trash2 } from "lucide-react";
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
import Select from "../components/Select.jsx";

function AdminProducts() {
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [products, setProducts] = useState([]);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [discountedPrice, setDiscountedPrice] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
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
          loadProducts();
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
      if (res.data.categories.length > 0) setCategoryId(res.data.categories[0]._id);
    });
  };

  const loadSubCategories = () => {
    axiosInstance.get("/subcategory").then((res) => {
      setSubCategories(res.data.subCategories);
      if (res.data.subCategories.length > 0) setSubCategoryId(res.data.subCategories[0]._id);
    });
  };

  // Uses the admin-only route, so drafts (publish: false) show up here too.
  const loadProducts = () => {
    axiosInstance.get("/product/admin/all").then((res) => setProducts(res.data.products));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!categoryId || !subCategoryId) {
      setError("Please create a category and sub-category first.");
      return;
    }
    setLoading(true);
    try {
      await axiosInstance.post("/product", {
        name,
        price: Number(price),
        discounted_price: discountedPrice ? Number(discountedPrice) : undefined,
        stock: stock ? Number(stock) : undefined,
        unit,
        category: [categoryId],
        subCategory: [subCategoryId],
      });
      setName(""); setPrice(""); setDiscountedPrice(""); setStock(""); setUnit("");
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create product.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this product?")) return;
    setError("");
    try {
      await axiosInstance.delete(`/product/${id}`);
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || "Could not delete product.");
    }
  };

  // Sends ONLY the publish field. The backend's updateProduct only touches fields it receives,
  // so this can't accidentally wipe out the product's name, price, etc.
  const togglePublish = async (product) => {
    try {
      await axiosInstance.put(`/product/${product._id}`, { publish: !product.publish });
      loadProducts();
    } catch (err) {
      console.error("Could not toggle publish:", err);
    }
  };

  if (checking) return <Loader label="Checking access..." />;
  if (!isAdmin) return null;

  const publishedCount = products.filter((p) => p.publish).length;
  const draftCount = products.length - publishedCount;

  return (
    <AdminLayout title="Products" subtitle="Add products, then publish them to show them in the shop.">
      <Alert className="mb-6">{error}</Alert>

      <div className="grid items-start gap-6 lg:grid-cols-[380px_1fr]">
        <Card className="animate-fade-up">
          <h2 className="text-lg font-bold">Add a product</h2>
          <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-2 gap-4">
            <Input
              label="Product name"
              placeholder="e.g. Toned Milk"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="col-span-2"
            />
            <Input
              label="Price (₹)"
              type="number"
              placeholder="58"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
            <Input
              label="Sale price (₹)"
              type="number"
              placeholder="Optional"
              value={discountedPrice}
              onChange={(e) => setDiscountedPrice(e.target.value)}
            />
            <Input label="Stock" type="number" placeholder="e.g. 40" value={stock} onChange={(e) => setStock(e.target.value)} />
            <Input label="Unit" placeholder="e.g. 1 L" value={unit} onChange={(e) => setUnit(e.target.value)} />

            <Select label="Category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="col-span-2">
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </Select>

            <Select
              label="Sub-category"
              value={subCategoryId}
              onChange={(e) => setSubCategoryId(e.target.value)}
              className="col-span-2"
            >
              {subCategories.map((sub) => (
                <option key={sub._id} value={sub._id}>
                  {sub.name}
                </option>
              ))}
            </Select>

            <Button type="submit" fullWidth loading={loading} className="col-span-2">
              {!loading && <Plus aria-hidden="true" />}
              {loading ? "Adding..." : "Add product"}
            </Button>
          </form>
        </Card>

        <Card padded={false} className="animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 sm:px-6 sm:pt-6">
            <h2 className="text-lg font-bold">All products</h2>
            <div className="flex gap-2">
              <Badge variant="success">{publishedCount} live</Badge>
              <Badge variant="neutral">
                {draftCount} {draftCount === 1 ? "draft" : "drafts"}
              </Badge>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-muted">
              <Package className="size-8 text-brand-300" aria-hidden="true" />
              No products yet. Add your first one.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-brand-100/80">
              {products.map((product) => (
                <li key={product._id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 sm:px-6">
                  <ProductThumb
                    name={product.name}
                    image={product.image?.[0]}
                    className="size-12 rounded-xl"
                    letterClass="text-lg"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold">{product.name}</p>
                      <Badge variant={product.publish ? "success" : "neutral"}>
                        {product.publish ? "Published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      ₹{product.discounted_price || product.price}
                      {product.discounted_price > 0 && product.discounted_price < product.price && (
                        <span className="ml-1.5 line-through">₹{product.price}</span>
                      )}
                      {product.unit && ` · ${product.unit}`}
                      {product.category?.length > 0 && ` · ${product.category.map((c) => c.name).join(", ")}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant={product.publish ? "glass" : "soft"} onClick={() => togglePublish(product)}>
                      {product.publish ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                      {product.publish ? "Unpublish" : "Publish"}
                    </Button>
                    <IconButton label={`Delete ${product.name}`} variant="danger" onClick={() => handleDelete(product._id)}>
                      <Trash2 />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}

export default AdminProducts;
