// Import the Product model, which talks to the "products" collection.
import productModel from "../models/product.model.js";

// Creates one product. Only admins are allowed.
export const createProduct = async (req, res) => {
    try {
        // Authorization check, same pattern as category and subcategory.
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can create products" });
        }

        const {
            name,
            image,
            category,
            subCategory,
            unit,
            stock,
            price,
            discounted_price,
            description,
            more_details
        } = req.body || {};

        // Required fields: name, category, and price. Everything else can default.
        if (!name) {
            return res.status(400).json({ success: false, message: "Please provide product name" });
        }
        if (!Array.isArray(category) || category.length === 0) {
            return res.status(400).json({ success: false, message: "Please provide at least one category id" });
        }
        if (!Array.isArray(subCategory) || subCategory.length === 0) {
            return res.status(400).json({ success: false, message: "Please provide at least one subcategory id" });
        }
        // price must be a number, and it must be greater than 0. A free or negative price is a mistake.
        if (price === undefined || price === null || Number(price) <= 0) {
            return res.status(400).json({ success: false, message: "Please provide a valid price" });
        }
        // discounted_price is optional, but if given, it must not be more than price.
        if (discounted_price !== undefined && discounted_price !== null && Number(discounted_price) > Number(price)) {
            return res.status(400).json({ success: false, message: "Discounted price cannot be higher than price" });
        }

        const product = await productModel.create({
            name,
            image,
            category,
            subCategory,
            unit,
            stock,
            price,
            discounted_price,
            description,
            more_details
        });

        return res.status(201).json({ success: true, message: "Product created", product });
    } catch (error) {
        console.error("Error creating product:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
// Returns published products, optionally filtered by a search term.
export const getProducts = async (req, res) => {
    try {
        // req.query reads values from the URL, like ?search=milk
        const { search } = req.query;

        // Start with the rule we always want: only published products.
        const filter = { publish: true };

        // If a search term was given, also require the name to match it.
        if (search) {
            // $regex lets us match PART of the name, not the whole thing.
            // "i" means case-insensitive, so "Milk" and "milk" both match.
            filter.name = { $regex: search, $options: "i" };
        }

        const products = await productModel
            .find(filter)
            .populate("category", "name image")
            .populate("subCategory", "name image")
            .sort({ createdAt: -1 });

        return res.status(200).json({ success: true, count: products.length, products });
    } catch (error) {
        console.error("Error getting products:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
// Updates one product. Only admins are allowed. Any field can be left out to keep its current value.
export const updateProduct = async (req, res) => {
    try {
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can update products" });
        }

        const { id } = req.params;

        // Only copy over fields that were actually sent, so an empty field never overwrites real data.
        const allowedFields = ["name", "image", "category", "subCategory", "unit", "stock", "price", "discounted_price", "description", "more_details", "publish"];
        const updates = {};
        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        // Only check price rules if price or discounted_price was part of this update.
        if (updates.price !== undefined && Number(updates.price) <= 0) {
            return res.status(400).json({ success: false, message: "Please provide a valid price" });
        }
        if (updates.discounted_price !== undefined && updates.price !== undefined && Number(updates.discounted_price) > Number(updates.price)) {
            return res.status(400).json({ success: false, message: "Discounted price cannot be higher than price" });
        }

        // { new: true } makes findByIdAndUpdate return the document AFTER the update, not before.
        const product = await productModel.findByIdAndUpdate(id, updates, { new: true });
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        return res.status(200).json({ success: true, message: "Product updated", product });
    } catch (error) {
        console.error("Error updating product:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Returns EVERY product, published or not. Only admins can see drafts.
export const getAllProductsAdmin = async (req, res) => {
    try {
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can view all products" });
        }

        const products = await productModel
            .find({})
            .populate("category", "name")
            .populate("subCategory", "name")
            .sort({ createdAt: -1 });

        return res.status(200).json({ success: true, count: products.length, products });
    } catch (error) {
        console.error("Error getting all products:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
export const deleteProduct = async (req, res) => {
    try {
        if (req.userRole !== "admin") {
            return res.status(403).json({ success: false, message: "Only admins can delete products" });
        }

        const { id } = req.params;
        const deleted = await productModel.findByIdAndDelete(id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        return res.status(200).json({ success: true, message: "Product deleted" });
    } catch (error) {
        console.error("Error deleting product:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};




