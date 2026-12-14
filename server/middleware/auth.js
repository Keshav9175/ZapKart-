// jsonwebtoken lets us check (verify) a token that our server signed at login.
import jwt from "jsonwebtoken";

// Middleware is a function that runs between the route and the controller.
// It either stops the request (sends a response) or calls next() to continue.
const auth = (req, res, next) => {
    try {
        // The client sends the token in the "Authorization" header, in this form: "Bearer <token>"
        const header = req.headers.authorization;

        // No header, or the wrong format, means the user did not send a login token.
        if (!header || !header.startsWith("Bearer ")) {
            return res.status(401).json({ success: false, message: "Please login first" });
        }

        // "Bearer abc.def.ghi" split by a space gives ["Bearer", "abc.def.ghi"]. We want index 1.
        const token = header.split(" ")[1];

        // jwt.verify checks two things: the signature (made with our secret) and the expiry date.
        // If either check fails, it throws an error, and the catch block below runs.
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Save who is calling on req, so the next function (the controller) knows the user.
        req.userId = decoded.id;
        req.userRole = decoded.role;

        // Everything is fine, so continue to the next function in the chain.
        next();
    } catch (error) {
        // Reaching here means the token was fake, changed, or expired.
        return res.status(401).json({ success: false, message: "Invalid or expired token" });
    }
};

export default auth;
