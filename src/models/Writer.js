import mongoose from 'mongoose';

const tagSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    href: { type: String, default: '#books', trim: true },
  },
  { _id: false }
);

const localizedWriterSchema = new mongoose.Schema(
  {
    name: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    about: { type: String, default: '', trim: true },
    tags: { type: [tagSchema], default: [] },
  },
  { _id: false }
);

const writerSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    email: { type: String, default: '', trim: true },
    photo: { type: String, default: '', trim: true },
    order: { type: Number, default: 0 },
    bn: { type: localizedWriterSchema, default: () => ({}) },
    en: { type: localizedWriterSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export default mongoose.model('Writer', writerSchema);
