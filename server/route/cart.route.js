import express from "express";
import auth from "../middleware/auth.js";
import { addToCart, getCart, updateCartItem, removeFromCart } from "../controllers/cart.controller.js";

const router = express.Router();

// Both routes need auth: a cart always belongs to one logged-in user.
router.post("/", auth, addToCart);
router.get("/", auth, getCart);
// :id in the path becomes req.params.id in the controller.
router.put("/:id", auth, updateCartItem);
router.delete("/:id", auth, removeFromCart);


export default router;
