import mongoose from 'mongoose';

const purchaseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'single'], required: true },
    newspaperDate: { type: String, default: null },
    amountInr: { type: Number, required: true },
    razorpayOrderId: { type: String, required: true, unique: true },
    razorpayPaymentId: { type: String, default: null },
    status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created' },
  },
  { timestamps: true }
);

purchaseSchema.index({ userId: 1, newspaperDate: 1, status: 1 });

export default mongoose.model('Purchase', purchaseSchema);
