import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    firstName: { type: String, default: '', trim: true },
    lastName: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: false },
    googleId: { type: String, default: null, index: true },
    avatar: { type: String, default: null },
    emailVerified: { type: Boolean, default: true },
    emailOtpHash: { type: String, default: null },
    emailOtpExpiresAt: { type: Date, default: null },
    resetCodeHash: { type: String, default: null },
    resetCodeExpiresAt: { type: Date, default: null },
    quizUnlockedStage: { type: Number, default: 1, min: 1, max: 5 },
    crmStatus: {
      type: String,
      enum: ['lead', 'reader', 'subscriber', 'vip', 'inactive'],
      default: 'reader',
    },
    crmNotes: { type: String, default: '', trim: true },
    crmTags: { type: [String], default: [] },
    lastContactedAt: { type: Date, default: null },
    subscription: {
      active: { type: Boolean, default: false },
      plan: { type: String, default: null },
      startsAt: { type: Date, default: null },
      expiresAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

userSchema.methods.hasActiveSubscription = function () {
  return Boolean(
    this.subscription?.active &&
      this.subscription?.expiresAt &&
      new Date(this.subscription.expiresAt) > new Date()
  );
};

export default mongoose.model('User', userSchema);
