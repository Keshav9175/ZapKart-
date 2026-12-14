import express from "express";
// The guard that checks the login token. It runs before createSubCategory.
import auth from "../middleware/auth.js";
// Add getSubCategories to the existing import.
import { createSubCategory, getSubCategories, deleteSubCategory } from "../controllers/subCategory.controller.js";

const router = express.Router();

// The full path will be /api/v1/subcategory (the prefix is added in index.js).
// auth checks the token first, then createSubCategory checks the role.
router.post("/", auth, createSubCategory);
// Public route, so no auth here.
router.get("/", getSubCategories);
router.delete("/:id", auth, deleteSubCategory);



export default router;
