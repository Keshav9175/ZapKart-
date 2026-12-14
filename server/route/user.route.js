import express from "express";
// Import the middleware. Its path goes up one folder, then into middleware/.
import auth from "../middleware/auth.js";
// Add resetPasswordController to the existing import.
import { createUsers, verifyEmail, loginController, getCurrentUser, forgotPasswordController, resetPasswordController } from "../controllers/user.controller.js";



const router = express.Router()

router.post("/register", createUsers)
router.post("/emailverified", verifyEmail)
router.post("/login", loginController)
router.get("/me", auth, getCurrentUser)
// POST because we are creating a reset token, which changes data on the server.
router.post("/forgot-password", forgotPasswordController);
// POST, because this changes the password in the database.
router.post("/reset-password", resetPasswordController);



export default router;