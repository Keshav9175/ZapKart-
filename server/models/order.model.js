import mongoose from "mongoose";
const orderSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    // orderId groups several order documents into one checkout.
    // It is required, but NOT unique, because one checkout can create several documents (one per product).
    orderId: {
        type: String,
        required: [true, "Provide orderId"]
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
    },
    product_details: {
        _id: String,
        name: String,
        image: Array
    },
    paymentId: {
        type: String,
        default: ""
    },
    paymentStatus: {
        type: String,
        default: ""
    },
    deliveryAddress: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Address"
    },
    subTotalAmt: {
        type: Number,
        default: 0
    },
    totalAmt: {
        type: Number,
        default: 0
    },
    invoice_receipt: {
        type: String,
        default: ""
    }
}, { timestamps: true })

const orderModel = mongoose.model("Order", orderSchema);
export default orderModel;
