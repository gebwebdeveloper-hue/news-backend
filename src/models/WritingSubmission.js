import mongoose from 'mongoose';

const writingSubmissionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    category: {
      type: String,
      enum: ['story', 'poem', 'essay', 'novel', 'other'],
      default: 'story',
    },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['new', 'reviewed', 'accepted', 'rejected'],
      default: 'new',
    },
  },
  { timestamps: true }
);

export default mongoose.model('WritingSubmission', writingSubmissionSchema);
