// Import the Category model, which talks to the "categories" collection in MongoDB.
import categoryModel from "../models/category.model.js";
import subCategoryModel from "../models/subCategory.model.js";
import productModel from "../models/product.model.js";


// Creates one category. Only admins are allowed.
export const createCategory = async (req, res) => {
    try {
        // req.userRole was saved by the auth middleware, from the token.
        // Authorization = checking what this logged-in user is allowed to do.
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can create categories" });
        }

        // Read the category details from the request body.
        const { name, image } = req.body || {};
        if (!name) {
            return res.status(400).json({ success: false, message: "Please provide category name" });
        }

        // create() builds a new document and saves it to MongoDB in one step.
        // If image is missing, the model's default ("") is used.
        const category = await categoryModel.create({ name, image });

        return res.status(201).json({ success: true, message: "Category created", category });
    } catch (error) {
        // MongoDB error code 11000 means "duplicate key": a document with this name already exists.
        // We check it here, so the client gets a clear 400 instead of a confusing 500.
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: "Category name already exists" });
        }
        console.error("Error creating category:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Returns all categories. Anyone can read them, so no login check is needed.
export const getCategories = async (req, res) => {
    try {
        // find({}) with an empty filter means "all documents in the collection".
        // sort({ name: 1 }) sorts the results A to Z. Use -1 for Z to A.
        const categories = await categoryModel.find({}).sort({ name: 1 });

        // count is handy for the frontend and for quick checks.
        return res.status(200).json({ success: true, count: categories.length, categories });
    } catch (error) {
        console.error("Error getting categories:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
// Deletes one category. Only admins are allowed.
export const deleteCategory = async (req, res) => {
    try {
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can delete categories" });
        }

        const { id } = req.params;

        // countDocuments checks how many sub-categories or products still point at this category.
        const subCount = await subCategoryModel.countDocuments({ category: id });
        const productCount = await productModel.countDocuments({ category: id });

        if (subCount > 0 || productCount > 0) {
            return res.status(400).json({
                success: false,
                message: `Cannot delete: used by ${subCount} subcategory(ies) and ${productCount} product(s)`
            });
        }

        const deleted = await categoryModel.findByIdAndDelete(id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Category not found" });
        }

        return res.status(200).json({ success: true, message: "Category deleted" });
    } catch (error) {
        console.error("Error deleting category:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};



