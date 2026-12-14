// Import the CartProduct model, which talks to the "cartproducts" collection.
import cartProductModel from "../models/cartproduct.model.js";

// Adds a product to the logged-in user's cart.
export const addToCart = async (req, res) => {
    try {
        const { productId, quantity } = req.body || {};
        if (!productId) {
            return res.status(400).json({ success: false, message: "Please provide productId" });
        }

        // If quantity wasn't sent, or is 0 or negative, default to 1.
        const qty = quantity && Number(quantity) > 0 ? Number(quantity) : 1;

        // req.userId comes from the auth middleware. Check if this product is already in this user's cart.
        const existing = await cartProductModel.findOne({ productId, userId: req.userId });

        if (existing) {
            // Already in the cart: add to the existing quantity instead of making a second row.
            existing.quantity += qty;
            await existing.save();
            return res.status(200).json({ success: true, message: "Cart updated", cartItem: existing });
        }

        // Not in the cart yet: create a new row.
        const cartItem = await cartProductModel.create({ productId, userId: req.userId, quantity: qty });
        return res.status(201).json({ success: true, message: "Added to cart", cartItem });
    } catch (error) {
        console.error("Error adding to cart:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Returns the logged-in user's cart, with product details populated in.
export const getCart = async (req, res) => {
    try {
        const cartItems = await cartProductModel
            .find({ userId: req.userId })
            .populate("productId", "name price discounted_price image unit");

        return res.status(200).json({ success: true, count: cartItems.length, cartItems });
    } catch (error) {
        console.error("Error getting cart:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Changes the quantity of one cart item. Only the owner can update it.
export const updateCartItem = async (req, res) => {
    try {
        // :id in the URL is read from req.params.
        const { id } = req.params;
        const { quantity } = req.body || {};

        if (!quantity || Number(quantity) <= 0) {
            return res.status(400).json({ success: false, message: "Please provide a valid quantity" });
        }

        // Checking BOTH _id and userId means a user can only ever touch their own cart item.
        const cartItem = await cartProductModel.findOne({ _id: id, userId: req.userId });
        if (!cartItem) {
            return res.status(404).json({ success: false, message: "Cart item not found" });
        }

        cartItem.quantity = Number(quantity);
        await cartItem.save();

        return res.status(200).json({ success: true, message: "Cart updated", cartItem });
    } catch (error) {
        console.error("Error updating cart item:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Removes one cart item. Only the owner can remove it.
export const removeFromCart = async (req, res) => {
    try {
        const { id } = req.params;

        // findOneAndDelete with both conditions deletes only if this item belongs to this user.
        const deleted = await cartProductModel.findOneAndDelete({ _id: id, userId: req.userId });
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Cart item not found" });
        }

        return res.status(200).json({ success: true, message: "Removed from cart" });
    } catch (error) {
        console.error("Error removing cart item:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};


