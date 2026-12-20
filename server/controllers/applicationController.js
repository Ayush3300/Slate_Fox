import Application from "../models/Application.js";
import Job from "../models/Job.js";
import User from "../models/User.js";
import Review from "../models/Review.js";

export const applyToJob = async (req, res) => {
    try {
        const user = req.user;
        const { jobId } = req.body;

        if (!user) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        if (user.role !== "worker") {
            return res.status(403).json({ message: "Only workers can apply" });
        }

        const job = await Job.findById(jobId).select("status capacity max_applications");

        if (!job || job.status !== "open") {
            return res.status(400).json({ message: "Job not available" });
        }

        const existing = await Application.findOne({
            job_id: jobId,
            worker_id: user.id,
        });

        if (existing) {
            return res.status(400).json({ message: "Already applied" });
        }

        const totalApplications = await Application.countDocuments({ job_id: jobId });

        if (totalApplications >= job.max_applications) {
            return res.status(400).json({
                message: "Application limit reached",
            });
        }

        const acceptedCount = await Application.countDocuments({
            job_id: jobId,
            status: "accepted",
        });

        if (acceptedCount >= job.capacity) {
            return res.status(400).json({
                message: "Job is full",
            });
        }

        const data = await Application.create({
            job_id: jobId,
            worker_id: user.id,
            status: "pending",
        });

        return res.status(201).json({
            message: "Application submitted",
            application: [data.toJSON()],
        });

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
};

export const getApplicationsByJob = async (req, res) => {
    try {
        const { jobId } = req.params;

        // ✅ Efficient Bulk Fetch: Gets applications and worker reputation
        const applications = await Application.find({ job_id: jobId });
        const workerIds = [...new Set(applications.map(app => app.worker_id))];

        const [workers, reviews] = await Promise.all([
            User.find({ id: { $in: workerIds } }).select("id name profile_image"),
            Review.find({ reviewee_id: { $in: workerIds } }).select("reviewee_id rating"),
        ]);

        const workerMap = new Map(workers.map(w => [w.id, w.toJSON()]));
        const reviewsByWorker = new Map();
        for (const r of reviews) {
            if (!reviewsByWorker.has(r.reviewee_id)) {
                reviewsByWorker.set(r.reviewee_id, []);
            }
            reviewsByWorker.get(r.reviewee_id).push(r.rating);
        }

        // ✅ REUSE LOGIC: Format the data exactly how your Profile Controller does
        const formattedApps = applications.map(appDoc => {
            const app = appDoc.toJSON();
            const worker = workerMap.get(app.worker_id) || {};
            const workerRatings = reviewsByWorker.get(app.worker_id) || [];
            const reviewCount = workerRatings.length;

            // Calculate Average (Same logic as profile controller)
            const avgRating = reviewCount > 0
                ? (workerRatings.reduce((sum, r) => sum + r, 0) / reviewCount).toFixed(1)
                : "0.0";

            return {
                ...app,
                worker: {
                    id: worker.id,
                    name: worker.name,
                    profile_image: worker.profile_image,
                    avgRating, // Now matches Profile data
                    reviewCount
                }
            };
        });

        return res.status(200).json({ applications: formattedApps });
    } catch (err) {
        console.error("Fetch Apps Error:", err.message);
        return res.status(500).json({ message: "Error fetching applicants with ratings" });
    }
};

export const getUserApplications = async (req, res) => {
    try {
        const user = req.user;

        if (user.role !== "worker") {
            return res.status(403).json({ message: "Only workers can view this" });
        }

        const apps = await Application.find({ worker_id: user.id }).populate("job_id");

        const data = apps.map(appDoc => {
            const app = appDoc.toJSON();
            const jobObj = app.job_id && typeof app.job_id === "object" ? app.job_id : null;
            return {
                ...app,
                job_id: jobObj ? jobObj.id : app.job_id,
                jobs: jobObj,
            };
        });

        return res.status(200).json({ applications: data });

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
};

export const updateApplicationStatus = async (req, res) => {
    try {
        const user = req.user;
        const { application_id } = req.params;
        const { status } = req.body;

        const allowed = ["pending", "accepted", "rejected"];

        if (!allowed.includes(status)) {
            return res.status(400).json({ message: "Invalid status" });
        }

        if (user.role !== "recruiter") {
            return res.status(403).json({ message: "Only recruiters can update" });
        }

        const application = await Application.findById(application_id).select("job_id");

        if (!application) {
            return res.status(404).json({ message: "Application not found" });
        }

        const job = await Job.findById(application.job_id).select("recruiter_id capacity status");

        if (!job || job.recruiter_id !== user.id) {
            return res.status(403).json({ message: "Not allowed" });
        }

        if (["in_progress", "completed", "cancelled"].includes(job.status)) {
            return res.status(400).json({
                message: "Cannot update applications for this job",
            });
        }

        if (status === "accepted") {
            const acceptedCount = await Application.countDocuments({
                job_id: application.job_id,
                status: "accepted",
            });

            if (acceptedCount >= job.capacity) {
                return res.status(400).json({
                    message: "Job capacity reached",
                });
            }
        }

        const data = await Application.findByIdAndUpdate(
            application_id,
            { status },
            { new: true, runValidators: true }
        );

        return res.status(200).json({
            message: "Application updated",
            application: data.toJSON(),
        });

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
};

export const cancelApplication = async (req, res) => {
    try {
        const user = req.user;
        const { jobId } = req.params; // Assuming we pass jobId in the URL

        if (!user) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        if (user.role !== "worker") {
            return res.status(403).json({ message: "Only workers can cancel applications" });
        }

        // 1. Check if the application actually exists
        const existingApp = await Application.findOne({
            job_id: jobId,
            worker_id: user.id,
        }).select("status");

        if (!existingApp) {
            return res.status(404).json({ message: "Application not found" });
        }

        // Prevent them from cancelling if they are already "accepted"
        if (existingApp.status === "accepted") {
            return res.status(400).json({ message: "Cannot cancel an accepted application. Please contact the recruiter." });
        }

        // 2. Delete the application
        await Application.findByIdAndDelete(existingApp._id);

        return res.status(200).json({
            message: "Application cancelled successfully",
        });

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
};