import addressModel from "../models/address.model.js";

// Saves a new address for the logged-in user.
export const addAddress = async (req, res) => {
    try {
        const { address_line, city, state, pincode, country, mobile } = req.body || {};

        if (!address_line || !city || !pincode) {
            return res.status(400).json({ success: false, message: "Please provide address_line, city and pincode" });
        }

        const address = await addressModel.create({
            userId: req.userId,
            address_line,
            city,
            state,
            pincode,
            country,
            mobile
        });

        return res.status(201).json({ success: true, message: "Address added", address });
    } catch (error) {
        console.error("Error adding address:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Returns only the logged-in user's own addresses.
export const getAddresses = async (req, res) => {
    try {
        const addresses = await addressModel.find({ userId: req.userId }).sort({ createdAt: -1 });
        return res.status(200).json({ success: true, count: addresses.length, addresses });
    } catch (error) {
        console.error("Error getting addresses:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
