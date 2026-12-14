import usersModel from "../models/user.model.js";
import bcrypt from "bcryptjs";
// jsonwebtoken creates and checks JWTs (JSON Web Tokens). A token is a signed "ID card" the client keeps after login.
import jwt from "jsonwebtoken";
import sendEmail from "../config/send Email.js";
import verifyEmailTemplates from "../utils/verifyEmailTemplates.js";
// crypto is a built-in Node.js library. We use it to make a random, hard-to-guess token.
import crypto from "crypto";
// Imports the reset email template we just created.
import resetPasswordTemplate from "../utils/resetPasswordTemplate.js";



export const createUsers = async (req, res) => {
    try {
        const { name, email, password, mobile } = req.body || {};
        if (!name || !email || !password || !mobile) {
            return res.status(400).json({ success: false, message: "Please provide name, email, password and mobile number" });
        }

        const user = await usersModel.findOne({ email });
        if (user) {
            return res.status(400).json({ success: false, message: "User already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new usersModel({
            name,
            email,
            password: hashedPassword,
            mobile
        });
        const save = await newUser.save();

                // The verify link must open the BACKEND (port 8080), because the server's GET /verify-email route does the verifying.
        // The React app (FRONTEND_URL, port 5173) has no /verify-email page.
        const verifyEmailUrl = `${process.env.BACKEND_URL}/verify-email?token=${save._id}`;

        const verifyEmail = await sendEmail({
            sendTo: email,
            subject: "Verify email from Blinkit",
            html: verifyEmailTemplates({
                name,
                url: verifyEmailUrl
            })
        });

        // Send back only the safe fields.
        // "save" is the full user document, and it includes the hashed password.
        // A password hash should never leave the server, so we pick the fields we need.
        return res.status(201).json({
            success: true,
            message: "User created successfully",
            user: {
                _id: save._id,       // the user's id, the client may need it later
                name: save.name,
                email: save.email,
                role: save.role
            },
            verifyEmail
        });
    } catch (error) {
        console.error("Error creating user:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Internal Server Error"
        });
    }
};

export const verifyEmailController = async (req, res) => {
    try {
        const { code } = req.body || {};
        const token = code || req.query.token || req.query.code;
        const isBrowser = req.headers.accept && req.headers.accept.includes("text/html");

        if (!token) {
            if (isBrowser) {
                return res.status(400).send(`
                    <div style="font-family: Arial, sans-serif; text-align: center; margin-top: 60px;">
                        <h2 style="color: #e53e3e;">Invalid Verification Link</h2>
                        <p style="color: #4b5563;">No verification token was provided.</p>
                    </div>
                `);
            }
            return res.status(400).json({
                message: "No verification token provided",
                error: true,
                success: false
            });
        }

        const user = await usersModel.findOne({ _id: token });

        if (!user) {
            if (isBrowser) {
                return res.status(400).send(`
                    <div style="font-family: Arial, sans-serif; text-align: center; margin-top: 60px;">
                        <h2 style="color: #e53e3e;">User Not Found</h2>
                        <p style="color: #4b5563;">This verification link is invalid or has expired.</p>
                    </div>
                `);
            }
            return res.status(400).json({
                message: "Invalid token or user not found",
                error: true,
                success: false
            });
        }

        if (user.emailverified) {
            if (isBrowser) {
                return res.send(`
                    <div style="font-family: Arial, sans-serif; text-align: center; margin-top: 60px;">
                        <h2 style="color: #0c831f;">Email Already Verified</h2>
                        <p style="color: #4b5563;">Your email address is already verified.</p>
                    </div>
                `);
            }
            return res.json({
                message: "Email already verified",
                success: true,
                error: false
            });
        }

        await usersModel.updateOne({ _id: token }, {
            emailverified: true
        });

        if (isBrowser) {
            return res.send(`
                <div style="font-family: Arial, sans-serif; text-align: center; margin-top: 60px;">
                    <h1 style="color: #0c831f;">✅ Email Verified Successfully!</h1>
                    <p style="font-size: 16px; color: #4b5563;">Your Blinkit account for <strong>${user.name}</strong> is now verified.</p>
                </div>
            `);
        }

        return res.json({
            message: "Email verified successfully",
            success: true,
            error: false
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || error,
            error: true,
            success: false
        });
    }
};

export const verifyEmail = verifyEmailController;

export async function loginController(req, res) {
    try {
        const { email, password } = req.body || {};
        if (!email || !password) {
            return res.status(400).json({
                message: "Please provide email and password",
                error: true,
                success: false
            });
        }
        const user = await usersModel.findOne({ email });
        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password",
                error: true,
                success: false
            });
        }

        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password",
                error: true,
                success: false
            });
        }

        if (!user.emailverified) {
            return res.status(403).json({
                message: "Please verify your email before logging in",
                error: true,
                success: false
            });
        }

        // Create a signed token that says "this is user X, with role Y".
        // jwt.sign(data, secret, options):
        //   - data: what we store inside the token (the user's id and role, never the password)
        //   - secret: a private key from .env. Only the server knows it, so only the server can create valid tokens.
        //   - expiresIn: the token stops working after 7 days, so a stolen token doesn't last forever.
        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(200).json({
            message: "Login successful",
            token,
            error: false,
            success: true,
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        return res.status(500).json({
            message: error.message || error,
            error: true,
            success: false
        });
    }
}

// Returns the currently logged-in user's details.
// This runs only after the auth middleware has checked the token.
export const getCurrentUser = async (req, res) => {
    try {
        // req.userId was saved by the auth middleware from the token.
        // findById looks up one user by its _id.
        // .select("-password ...") removes those fields from the result, so the hash never leaves the server.
        const user = await usersModel
            .findById(req.userId)
            .select("-password -refreshtoken -forgot_password_token");

        // The token was valid, but the user may have been deleted since login.
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({ success: true, user });
    } catch (error) {
        // Database or unexpected errors end up here.
        console.error("Error getting current user:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// Step 1 of password reset: create a reset code for the user with this email.
export const forgotPasswordController = async (req, res) => {
    try {
        // Read the email from the request body.
        const { email } = req.body || {};
        if (!email) {
            return res.status(400).json({ success: false, message: "Please provide email" });
        }

        const user = await usersModel.findOne({ email });

        // Same reply whether or not the email exists.
        // If we said "No user found", anyone could check which emails are registered.
        if (!user) {
            return res.status(200).json({ success: true, message: "If this email exists, a reset link will be sent" });
        }

        // randomBytes(32) makes 32 random bytes. toString("hex") turns them into 64 characters.
        const resetToken = crypto.randomBytes(32).toString("hex");

        // Date.now() is milliseconds since 1970. Adding 60 * 60 * 1000 adds one hour.
        const expiry = new Date(Date.now() + 60 * 60 * 1000);

        // Save the token and its expiry on this user.
        await usersModel.updateOne(
            { _id: user._id },
            { forgot_password_token: resetToken, forgot_password_expire: expiry }
        );

        // Build the link the user will click. The frontend reset page (built later) reads the token from the URL.
        const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

        // Send the email. sendEmail is the helper from config/send Email.js.
        // It logs its own errors and does not throw, so a failed email won't crash this request.
        await sendEmail({
            sendTo: email,
            subject: "Reset your Blinkit password",
            html: resetPasswordTemplate({ name: user.name, url: resetUrl })
        });

        // The token is never sent back in the reply now. Only the email has it.
        return res.status(200).json({ success: true, message: "If this email exists, a reset link will be sent" });

    } catch (error) {
        console.error("Error in forgot password:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
// Step 2 of password reset: check the token from the email and save a new password.
export const resetPasswordController = async (req, res) => {
    try {
        // The token comes from the reset link, and the new password from the request body.
        const { token, newPassword } = req.body || {};
        if (!token || !newPassword) {
            return res.status(400).json({ success: false, message: "Please provide token and newPassword" });
        }

        // findOne with two conditions:
        //   1. the token matches what we saved
        //   2. the expiry time is still in the future ($gt means "greater than")
        // If the link is old, or the token is wrong, no user is found.
        const user = await usersModel.findOne({
            forgot_password_token: token,
            forgot_password_expire: { $gt: new Date() }
        });

        if (!user) {
            return res.status(400).json({ success: false, message: "Invalid or expired token" });
        }

        // Hash the new password, just like we do at register. Never store it as plain text.
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Save the new password, and clear the token and expiry so the same link can't be used again.
        await usersModel.updateOne(
            { _id: user._id },
            {
                password: hashedPassword,
                forgot_password_token: null,
                forgot_password_expire: null
            }
        );

        return res.status(200).json({ success: true, message: "Password reset successfully" });
    } catch (error) {
        console.error("Error in reset password:", error);
        return res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};






