import express from "express";
import auth from "../middleware/auth.js";
import { createProduct, getProducts, updateProduct, getAllProductsAdmin, deleteProduct } from "../controllers/product.controller.js";

const router = express.Router();

// Full path: /api/v1/product
router.post("/", auth, createProduct);
router.get("/", getProducts);
router.get("/admin/all", auth, getAllProductsAdmin);
router.put("/:id", auth, updateProduct);
router.delete("/:id", auth, deleteProduct);



export default router;
