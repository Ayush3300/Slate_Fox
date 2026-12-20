import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Review from "../models/Review.js";

export const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password required",
            });
        }

        const dbUser = await User.findOne({ email: email.toLowerCase().trim() }).select("+password");

        if (!dbUser) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        const isMatch = await bcrypt.compare(password, dbUser.password);

        if (!isMatch) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        const access_token = jwt.sign(
            { id: dbUser.id, role: dbUser.role },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        return res.status(200).json({
            message: "Login successful",
            user: dbUser.toJSON(),
            access_token,
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
        });
    }
};

export const signup = async (req, res) => {
    try {
        const { name, email, password, phone, role, profile_image, bio } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json({
                message: "Name, email, password and role are required",
            });
        }

        const normalizedEmail = email.toLowerCase().trim();
        const existingUser = await User.findOne({ email: normalizedEmail });

        if (existingUser) {
            return res.status(400).json({
                message: "User with this email already exists",
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            id: crypto.randomUUID(),
            name,
            email: normalizedEmail,
            password: hashedPassword,
            phone,
            role,
            profile_image,
            bio,
        });

        return res.status(201).json({
            message: "Account created successfully",
            user: user.toJSON(),
        });

    } catch (err) {
        console.error("Signup Error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const getCurrentUser = async (req, res) => {
    try {
        
        if(!req.user) {
            return res.status(401).json({message: "Unauthorized"});
        }

        const data = await User.findOne({ id: req.user.id });

        if (!data) {
            return res.status(404).json({ message: "User not found" });
        }

        req.user = data.toJSON();

        return res.status(200).json({
            user: req.user
        });

    }
    catch (err) {
        return res.status(500).json({message: "Internal server error"});
    }
};

export const getUserById = async (req, res) => {
    try {
        const { userId } = req.params;

        // Fetch User Info
        const userProfile = await User.findOne({ id: userId });

        // ✅ Calculate Average Rating
        const reviews = await Review.find({ reviewee_id: userId }).select("rating");

        let avgRating = 0;
        if (reviews && reviews.length > 0) {
            const sum = reviews.reduce((acc, curr) => acc + curr.rating, 0);
            avgRating = (sum / reviews.length).toFixed(1);
        }

        return res.status(200).json({
            user: { ...(userProfile ? userProfile.toJSON() : {}), avgRating, reviewCount: reviews.length }
        });
    } catch (err) {
        return res.status(500).json({ message: "Error fetching profile" });
    }
};

export const updateProfile = async (req, res) => {
    try {
        const { userId } = req.params;
        const loggedInUser = req.user;

        // ✅ SECURITY: Ensure the person making the request is updating their OWN profile
        if (loggedInUser.id !== userId) {
            return res.status(403).json({
                message: "Unauthorized: You can only update your own profile"
            });
        }

        // Extract the fields we safely allow the user to update
        // ✅ Added 'bio' to the destructuring
        const { name, phone, profile_image, bio } = req.body;

        // Build the updates object dynamically (only update what was sent)
        const updates = {};
        if (name) updates.name = name;
        if (phone) updates.phone = phone;
        if (profile_image) updates.profile_image = profile_image;
        if (bio !== undefined) updates.bio = bio; 
        
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No fields provided to update"
            });
        }

        const updatedUser = await User.findOneAndUpdate(
            { id: userId },
            { $set: updates },
            { new: true, runValidators: true }
        ).select("id name email phone role profile_image bio");

        if (!updatedUser) {
            return res.status(404).json({ message: "User not found" });
        }

        return res.status(200).json({
            message: "Profile updated successfully",
            user: updatedUser.toJSON(),
        });

    } catch (err) {
        console.error("Update Profile Error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
};