import Job from "../models/Job.js";
import Application from "../models/Application.js";
import Review from "../models/Review.js";

export const submitOrUpdateReview = async (req, res) => {
    try {
        const reviewer_id = req.user.id; // The person logged in
        const { job_id, reviewee_id, rating, comment } = req.body;

        // 1. Basic Validation
        if (!job_id || !reviewee_id || !rating) {
            return res.status(400).json({ message: "Job ID, Reviewee ID, and Rating are required" });
        }

        // 2. Verify Job Completion
        const job = await Job.findById(job_id).select("status recruiter_id");

        if (!job) return res.status(404).json({ message: "Job not found" });

        if (job.status !== "completed") {
            return res.status(400).json({ message: "Reviews can only be submitted for completed jobs" });
        }

        // 3. Security: Check if these people were actually involved in this job
        // If the reviewer is the recruiter, the reviewee must be an accepted worker
        // If the reviewer is a worker, the reviewee must be the job's recruiter
        const participation = await Application.findOne({
            job_id,
            status: "accepted",
            $or: [{ worker_id: reviewer_id }, { worker_id: reviewee_id }],
        }).select("_id");

        if (!participation && job.recruiter_id !== reviewer_id) {
            return res.status(403).json({ message: "You were not part of this job" });
        }

        // 4. Upsert Review (Insert or Update if exists)
        const data = await Review.findOneAndUpdate(
            { job_id, reviewer_id, reviewee_id },
            { $set: { rating, comment } },
            { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
        );

        return res.status(200).json({
            message: "Review saved successfully",
            review: data.toJSON()
        });

    } catch (err) {
        console.error("Review Error:", err);
        return res.status(500).json({ message: "Internal server error" });
    }
};

// Fetch a specific review (to pre-fill the "Edit" state on frontend)
export const getMyReviewForJob = async (req, res) => {
    try {
        const { job_id, reviewee_id } = req.query;
        const reviewer_id = req.user.id;

        const data = await Review.findOne({
            job_id,
            reviewer_id,
            reviewee_id,
        });

        return res.status(200).json({ review: data ? data.toJSON() : null });
    } catch (err) {
        return res.status(500).json({ message: "Error fetching review" });
    }
};