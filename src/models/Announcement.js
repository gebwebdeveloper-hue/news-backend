import mongoose from 'mongoose';

const localizedAnnouncementSchema = new mongoose.Schema(
  {
    title: { type: String, default: '', trim: true },
    summary: { type: String, default: '', trim: true },
    body: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true },
    linkLabel: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const announcementSchema = new mongoose.Schema(
  {
    isPinned: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    publishedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    order: { type: Number, default: 0 },
    attachmentUrl: { type: String, default: '', trim: true },
    attachmentType: { type: String, enum: ['', 'image', 'pdf'], default: '' },
    attachmentName: { type: String, default: '', trim: true },
    linkUrl: { type: String, default: '', trim: true },
    bn: { type: localizedAnnouncementSchema, default: () => ({}) },
    en: { type: localizedAnnouncementSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export default mongoose.model('Announcement', announcementSchema);
