import mongoose from "mongoose";
import dotenv from "dotenv";
import dns from "node:dns";

dotenv.config();

// Ensure Node resolves MongoDB SRV records via public DNS (fixes Windows querySrv ECONNREFUSED)
try {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (err) {
    // fallback to default
}

async function connectDB() {
    try {
        if (!process.env.MONGODB_URI) {
            throw new Error("Please provide MONGODB_URI in the .env file");
        }
        await mongoose.connect(process.env.MONGODB_URI);
        console.log("MongoDB connected successfully");
    } catch (error) {
        console.error("MongoDB connection error:", error.message || error);
        process.exit(1);
    }
}

export default connectDB;