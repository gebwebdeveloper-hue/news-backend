import mongoose from 'mongoose';

const advertiseInquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    contact: { type: String, required: true, trim: true },
    placement: { type: String, default: 'banner', trim: true },
    message: { type: String, default: '', trim: true },
    status: { type: String, enum: ['new', 'contacted', 'closed'], default: 'new' },
  },
  { timestamps: true }
);

export default mongoose.model('AdvertiseInquiry', advertiseInquirySchema);
