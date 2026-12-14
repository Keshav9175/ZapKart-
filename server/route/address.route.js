import express from "express";
import auth from "../middleware/auth.js";
import { addAddress, getAddresses } from "../controllers/address.controller.js";

const router = express.Router();

router.post("/", auth, addAddress);
router.get("/", auth, getAddresses);

export default router;
