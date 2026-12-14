import mongoose from "mongoose";
const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "provide name"],
    },
    email: {
        type: String,
        required: [true, "provide email"],
        unique: true
    },
    password: {
        type: String,
        required: [true, "provide password"],
    },
    avtar: {
        type: String,
        default: "https://cdn-icons-png.flaticon.com/512/149/149071.png"
    },
    mobile: {
        type: String,
        required: [true, "provide mobile"],
        unique: true
    },
    refreshtoken: {
        type: String,
        // "default" sets the value when a new user is created without a refresh token.
        // The old name "defoult" was a typo, and Mongoose silently ignored it.
        default: ""
    },
    emailverified: {
        type: Boolean,
        default: false
    },
    mobileverified: {
        type: Boolean,
        default: false
    },

    last_login_date: {
        type: Date,
        default: Date.now
    },

    status: {
        type: String,
        enum: ["active", "inactive", "suspended"],
        default: "active"
    },

    address: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Address"
        }
    ],

    shopping_cart: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CartProduct"
        }
    ],

    order_history: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order"
        }
    ],
    forgot_password_token: {
        type: String,
        default: null
    },
    forgot_password_expire: {
        type: Date,
        default: Date.now
    },
    role: {
        type: String,
        enum: ["user", "admin", "delivery"],
        default: "user"
    }
}, { timestamps: true });

const Usermodel = mongoose.model("User", userSchema);
export default Usermodel;