import mongoose from 'mongoose';

const newspaperSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    year: { type: Number, required: true, index: true },
    month: { type: Number, required: true, min: 1, max: 12, index: true },
    day: { type: Number, required: true, min: 1, max: 31 },
    title: { type: String, required: true, trim: true },
    cloudinaryPublicId: { type: String, required: true },
    cloudinaryResourceType: { type: String, default: 'raw' },
    cloudinaryDeliveryType: { type: String, default: 'authenticated' },
    fileSizeBytes: { type: Number, default: 0 },
    coverImageUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

newspaperSchema.index({ year: -1, month: -1, day: -1 });

export default mongoose.model('Newspaper', newspaperSchema);
