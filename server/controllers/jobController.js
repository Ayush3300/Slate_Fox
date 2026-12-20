import Job from "../models/Job.js";
import Application from "../models/Application.js";
import User from "../models/User.js";


export const createJob = async (req, res) => {
    try {
        const user = req.user;

        if (!user) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        if (user.role !== "recruiter") {
            return res.status(403).json({ message: "Only recruiters can post jobs" });
        }

        const {
            title,
            description,
            location,
            salary,
            scheduled_at,
            ends_at,
            capacity,
            max_applications,
        } = req.body;

        if (!title || !location || !salary || !scheduled_at || !ends_at || !capacity) {
            return res.status(400).json({
                message: "Title, Location, Salary, Start time, End time and Capacity are required",
            });
        }

        if (new Date(ends_at) < new Date(scheduled_at)) {
            return res.status(400).json({
                message: "End time must be after Start time",
            });
        }

        if (max_applications && max_applications < capacity) {
            return res.status(400).json({
                message: "Max applications should be >= capacity",
            });
        }

        const data = await Job.create({
            recruiter_id: user.id,
            title,
            description,
            location,
            salary,
            scheduled_at,
            ends_at,
            status: "open",
            capacity,
            max_applications: max_applications || capacity * 5, // 🔥 better default
        });

        return res.status(201).json({
            message: "Job posted successfully",
            job: data.toJSON(),
        });

    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const getAllJobs = async (req, res) => {
    try {
        const { search, location, sort } = req.query;

        const filter = { status: "open" }; // Only show active jobs

        // ✅ 1. Search by Title (Case-insensitive)
        if (search) {
            filter.title = { $regex: search, $options: "i" };
        }

        // ✅ 2. Filter by Location
        if (location) {
            filter.location = location;
        }

        // ✅ 3. Sorting Logic
        let sortOption = { created_at: -1 }; // Default: Newest first
        if (sort === "salary_high") {
            sortOption = { salary: -1 };
        } else if (sort === "salary_low") {
            sortOption = { salary: 1 };
        }

        const data = await Job.find(filter).sort(sortOption);

        return res.status(200).json({ jobs: data.map(j => j.toJSON()) });
    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const getJobById = async (req, res) => {
    try {
        const { jobId } = req.params;

        const job = await Job.findById(jobId);

        if (!job) {
            return res.status(404).json({ message: "Job not found" });
        }

        const recruiter = await User.findOne({ id: job.recruiter_id }).select("id name profile_image");

        const data = {
            ...job.toJSON(),
            recruiter: recruiter ? { id: recruiter.id, name: recruiter.name, profile_image: recruiter.profile_image } : null,
        };

        return res.status(200).json({ job: data });

    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const cancelJob = async (req, res) => {
    try {
        const user = req.user;
        const { jobId } = req.params;

        if (!user) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        const data = await Job.findById(jobId);

        if (!data) {
            return res.status(404).json({ message: "Job not found" });
        }

        if (data.recruiter_id !== user.id) {
            return res.status(403).json({
                message: "You are not allowed to cancel this job",
            });
        }

        if (data.status === "completed") {
            return res.status(400).json({
                message: "Cannot cancel a completed job",
            });
        }

        await Job.findByIdAndUpdate(jobId, { status: "cancelled" });

        return res.status(200).json({
            message: "Job cancelled successfully",
        });

    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const updateJob = async (req, res) => {
    try {
        const {
            title,
            description,
            location,
            salary,
            scheduled_at,
            ends_at,
            capacity,
            max_applications,
        } = req.body;

        const { jobId } = req.params;
        const user = req.user;

        if (!user) {
            return res.status(401).json({ message: "Unauthorized" });
        }

        const job = await Job.findById(jobId);

        if (!job) {
            return res.status(404).json({ message: "Job not found" });
        }

        if (["in_progress", "completed"].includes(job.status)) {
            return res.status(400).json({
                message: "Cannot edit ongoing or completed jobs",
            });
        }

        if (job.status === "cancelled") {
            return res.status(400).json({
                message: "Cannot edit cancelled job",
            });
        }

        if (user.id !== job.recruiter_id) {
            return res.status(403).json({
                message: "You are not allowed to edit this job",
            });
        }

        const updates = {};
        if (title) updates.title = title;
        if (description) updates.description = description;
        if (location) updates.location = location;
        if (salary) updates.salary = salary;
        if (scheduled_at) updates.scheduled_at = scheduled_at;
        if (ends_at) updates.ends_at = ends_at;
        if (capacity) updates.capacity = capacity;
        if (max_applications) updates.max_applications = max_applications;

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No fields provided to update",
            });
        }

        const newStart = updates.scheduled_at || job.scheduled_at;
        const newEnd = updates.ends_at || job.ends_at;

        if (new Date(newEnd) < new Date(newStart)) {
            return res.status(400).json({
                message: "End time must be after start time",
            });
        }

        const newCapacity = updates.capacity || job.capacity;
        const newMaxApps = updates.max_applications || job.max_applications;

        if (newMaxApps < newCapacity) {
            return res.status(400).json({
                message: "Max applications should be >= capacity",
            });
        }

        const updatedJob = await Job.findByIdAndUpdate(
            jobId,
            { $set: updates },
            { new: true, runValidators: true }
        );

        return res.status(200).json({
            message: "Job updated successfully",
            job: updatedJob.toJSON(),
        });

    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const getMyPostedJobs = async (req, res) => {
    try {
        const user = req.user;

        // Safety check: Ensure they are actually a recruiter
        if (!user || user.role !== "recruiter") {
            return res.status(403).json({ message: "Only recruiters can view their posted jobs" });
        }

        const data = await Job.find({ recruiter_id: user.id }).sort({ created_at: -1 });

        return res.status(200).json({
            jobs: data.map(j => j.toJSON()),
        });

    } catch (err) {
        return res.status(500).json({ message: "Internal server error" });
    }
};

export const getDashboardStats = async (req, res) => {
    try {
        const user = req.user;
        const stats = {};

        if (user.role === 'worker') {
            // Count my applications
            const totalApps = await Application.countDocuments({ worker_id: user.id });

            // Count my accepted jobs
            const acceptedApps = await Application.countDocuments({
                worker_id: user.id,
                status: 'accepted',
            });

            stats.totalApplications = totalApps || 0;
            stats.acceptedApplications = acceptedApps || 0;
        }

        else if (user.role === 'recruiter') {
            // Count my posted jobs
            const totalJobs = await Job.countDocuments({ recruiter_id: user.id });

            // Count pending applications across all my jobs
            const myJobs = await Job.find({ recruiter_id: user.id }).select('_id');
            const jobIds = myJobs.map(j => j._id);

            const pendingApps = await Application.countDocuments({
                job_id: { $in: jobIds },
                status: 'pending',
            });

            stats.totalPostedJobs = totalJobs || 0;
            stats.pendingReview = pendingApps || 0;
        }

        return res.status(200).json(stats);
    } catch (err) {
        return res.status(500).json({ message: "Error fetching stats" });
    }
};