import mongoose from 'mongoose';

const localizedSlideSchema = new mongoose.Schema(
  {
    titleHighlight: { type: String, default: '' },
    titleMain: { type: String, default: '' },
    subtitleLine1: { type: String, default: '' },
    subtitleLine2: { type: String, default: '' },
    cta: { type: String, default: '' },
  },
  { _id: false }
);

const slideSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true },
    bgImageUrl: { type: String, default: '/Vintage Library Bookshelf Background.png' },
    bgMediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    bgCloudinaryPublicId: { type: String, default: null },
    mobileBgImageUrl: { type: String, default: '' },
    mobileBgMediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    mobileBgCloudinaryPublicId: { type: String, default: null },
    bn: { type: localizedSlideSchema, required: true },
    en: { type: localizedSlideSchema, required: true },
  },
  { _id: false }
);

const homeSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    bgImageUrl: { type: String, default: '/Vintage Library Bookshelf Background.png' },
    bgMediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    bgCloudinaryPublicId: { type: String, default: null },
    mobileBgImageUrl: { type: String, default: '' },
    mobileBgMediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    mobileBgCloudinaryPublicId: { type: String, default: null },
    slides: { type: [slideSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model('HomeSettings', homeSettingsSchema);
