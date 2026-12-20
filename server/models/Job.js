import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
    {
        recruiter_id: {
            type: String,
            required: true,
            index: true,
        },
        title: {
            type: String,
            required: true,
        },
        description: {
            type: String,
        },
        location: {
            type: String,
            required: true,
        },
        salary: {
            type: Number,
            required: true,
        },
        scheduled_at: {
            type: Date,
            required: true,
        },
        ends_at: {
            type: Date,
            required: true,
        },
        status: {
            type: String,
            default: "open",
            enum: ["open", "in_progress", "completed", "cancelled"],
        },
        capacity: {
            type: Number,
            required: true,
        },
        max_applications: {
            type: Number,
        },
    },
    {
        timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
        toJSON: {
            virtuals: true,
            transform: (_doc, ret) => {
                ret.id = ret._id.toString();
                delete ret._id;
                delete ret.__v;
                return ret;
            },
        },
        toObject: {
            virtuals: true,
            transform: (_doc, ret) => {
                ret.id = ret._id.toString();
                delete ret._id;
                delete ret.__v;
                return ret;
            },
        },
    }
);

const Job = mongoose.model("Job", jobSchema);

export default Job;
