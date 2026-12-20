import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const requireAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ message: "Not authenticated" });
        }

        const token = authHeader?.split(" ")?.[1];

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (err) {
            return res.status(401).json({ message: "Invalid token" });
        }

        const dbUser = await User.findOne({ id: decoded.id });

        if (!dbUser) {
            return res.status(401).json({ message: "User not found" });
        }

        req.user = dbUser.toJSON();

        next();

    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};