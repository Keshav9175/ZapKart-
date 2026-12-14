import crypto from "crypto";
import orderModel from "../models/order.model.js";
import cartProductModel from "../models/cartproduct.model.js";
import addressModel from "../models/address.model.js";

// Turns the logged-in user's cart into an order, then empties the cart.
export const createOrder = async (req, res) => {
    try {
        const { addressId } = req.body || {};
        if (!addressId) {
            return res.status(400).json({ success: false, message: "Please provide addressId" });
        }

        // Ownership check: this address must belong to the logged-in user.
        const address = await addressModel.findOne({ _id: addressId, userId: req.userId });
        if (!address) {
            return res.status(404).json({ success: false, message: "Address not found" });
        }

        // Get the user's cart, with product price and name filled in.
        const cartItems = await cartProductModel
            .find({ userId: req.userId })
            .populate("productId", "name image price discounted_price");

        if (cartItems.length === 0) {
            return res.status(400).json({ success: false, message: "Your cart is empty" });
        }

        // One orderId groups every item of this checkout together.
        const orderId = `ORD-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

        // Build one order document per cart item.
        const orderDocs = cartItems.map((item) => {
            const price = item.productId.discounted_price || item.productId.price;
            return {
                userId: req.userId,
                orderId,
                productId: item.productId._id,
                product_details: {
                    _id: item.productId._id,
                    name: item.productId.name,
                    image: item.productId.image
                },
                paymentId: "",
                paymentStatus: "CASH ON DELIVERY",
                deliveryAddress: address._id,
                subTotalAmt: item.productId.price * item.quantity,
                totalAmt: price * item.quantity
            };
        });

        // insertMany saves every order document in one database call.
        const orders = await orderModel.insertMany(orderDocs);

        // Checkout is done, so clear the cart.
        await cartProductModel.deleteMany({ userId: req.userId });

        return res.status(201).json({ success: true, message: "Order placed", orderId, orders });
    } catch (error) {
        console.error("Error creating order:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Returns the logged-in user's own order history.
export const getOrders = async (req, res) => {
    try {
        const orders = await orderModel
            .find({ userId: req.userId })
            .populate("deliveryAddress")
            .sort({ createdAt: -1 });

        return res.status(200).json({ success: true, count: orders.length, orders });
    } catch (error) {
        console.error("Error getting orders:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
