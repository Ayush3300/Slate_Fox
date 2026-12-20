import mongoose from "mongoose";

const applicationSchema = new mongoose.Schema(
    {
        job_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job",
            required: true,
            index: true,
        },
        worker_id: {
            type: String,
            required: true,
            index: true,
        },
        status: {
            type: String,
            default: "pending",
            enum: ["pending", "accepted", "rejected"],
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

applicationSchema.index({ job_id: 1, worker_id: 1 }, { unique: true });

const Application = mongoose.model("Application", applicationSchema);

export default Application;
