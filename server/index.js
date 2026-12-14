import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import helmet from "helmet";

import connectDB from "./config/connectDB.js";
import userRouter from "./route/user.route.js";
// The category routes, which handle everything under /api/v1/category.
import categoryRouter from "./route/category.route.js";
import { verifyEmailController } from "./controllers/user.controller.js";
// The sub-category routes, which handle everything under /api/v1/subcategory.
import subCategoryRouter from "./route/subCategory.route.js";
import productRouter from "./route/product.route.js";
import cartRouter from "./route/cart.route.js";
import addressRouter from "./route/address.route.js";
import orderRouter from "./route/order.route.js";






dotenv.config();




const app = express();

const PORT = process.env.PORT || 8080;

// CORS configuration
app.use(
    cors({
        origin: process.env.FRONTEND_URL || "http://localhost:5173",
        credentials: true,
    })
);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(morgan("dev"));
app.use(cookieParser());

// Test route
app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: `Blinkit Clone API is running on port ${PORT}`,
    });
});

// Verify email route
app.get("/verify-email", verifyEmailController);

// User routes
app.use("/api/v1/user", userRouter);

// Every route in category.route.js starts with /api/v1/category.
app.use("/api/v1/category", categoryRouter);

// Every route in subCategory.route.js starts with /api/v1/subcategory.
app.use("/api/v1/subcategory", subCategoryRouter);

app.use("/api/v1/product", productRouter);
app.use("/api/v1/cart", cartRouter);
app.use("/api/v1/address", addressRouter);
app.use("/api/v1/order", orderRouter);









// Connect to database and start server
connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Failed to connect to MongoDB:", error);
        process.exit(1);
    });