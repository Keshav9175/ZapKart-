// Import the SubCategory model, which talks to the "subcategories" collection.
import subCategoryModel from "../models/subCategory.model.js";
import productModel from "../models/product.model.js";


// Creates one sub-category. Only admins are allowed.
export const createSubCategory = async (req, res) => {
    try {
        // Authorization check, the same as for categories.
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can create subcategories" });
        }

        // Read the details from the body. category is a list of category ids.
        const { name, image, category } = req.body || {};
        if (!name) {
            return res.status(400).json({ success: false, message: "Please provide subcategory name" });
        }

        // Array.isArray checks that category is a real list.
        // length === 0 catches an empty list. A sub-category must belong to at least one category.
        if (!Array.isArray(category) || category.length === 0) {
            return res.status(400).json({ success: false, message: "Please provide at least one category id" });
        }

        // Save the new sub-category. The category array holds the ids from the categories collection.
        const subCategory = await subCategoryModel.create({ name, image, category });

        return res.status(201).json({ success: true, message: "Subcategory created", subCategory });
    } catch (error) {
        console.error("Error creating subcategory:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Returns all sub-categories. Public, so no login check.
export const getSubCategories = async (req, res) => {
    try {
        // find({}) gets every sub-category.
        // .populate("category", "name image") replaces each category id with
        // the matching category document, but only its "name" and "image" fields.
        const subCategories = await subCategoryModel
            .find({})
            .populate("category", "name image")
            .sort({ name: 1 });

        return res.status(200).json({ success: true, count: subCategories.length, subCategories });
    } catch (error) {
        console.error("Error getting subcategories:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
export const deleteSubCategory = async (req, res) => {
    try {
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can delete subcategories" });
        }

        const { id } = req.params;
        const productCount = await productModel.countDocuments({ subCategory: id });

        if (productCount > 0) {
            return res.status(400).json({
                success: false,
                message: `Cannot delete: used by ${productCount} product(s)`
            });
        }

        const deleted = await subCategoryModel.findByIdAndDelete(id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Subcategory not found" });
        }

        return res.status(200).json({ success: true, message: "Subcategory deleted" });
    } catch (error) {
        console.error("Error deleting subcategory:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};


