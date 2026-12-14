import express from "express";
// The guard that checks the login token. It runs before createCategory.
import auth from "../middleware/auth.js";
// Add getCategories to the existing import.
import { createCategory, getCategories, deleteCategory } from "../controllers/category.controller.js";


const router = express.Router();

// "/" here means the full path is /api/v1/category (the prefix is added in index.js).
// auth checks the token first. If it passes, createCategory checks the role.
router.post("/", auth, createCategory);
// GET has no auth in the middle, because reading the list is public.
router.get("/", getCategories);
router.delete("/:id", auth, deleteCategory);



export default router;
