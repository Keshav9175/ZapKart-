import mongoose from "mongoose";

const addressSchema = new mongoose.Schema({
    // userId links this address to the user who owns it, the same pattern as cart items.
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    address_line: {
        type: String,
        default: ""
    },
    city: {
        type: String,
        default: ""
    },
    state: {
        type: String,
        default: ""
    },
    pincode: {
        type: String,
        default: ""
    },
    country: {
        type: String,
        default: ""
    },
    mobile: {
        type: Number,
        default: 0
    }
}, { timestamps: true })

const addressModel = mongoose.model("Address", addressSchema);
export default addressModel;
