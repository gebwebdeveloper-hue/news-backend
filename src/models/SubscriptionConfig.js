import mongoose from 'mongoose';

export const DEFAULT_PRICING = {
  monthlyInr: 59,
  quarterlyInr: 159,
  yearlyInr: 599,
};

const subscriptionConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    monthlyInr: { type: Number, required: true, min: 1, default: DEFAULT_PRICING.monthlyInr },
    quarterlyInr: { type: Number, required: true, min: 1, default: DEFAULT_PRICING.quarterlyInr },
    yearlyInr: { type: Number, required: true, min: 1, default: DEFAULT_PRICING.yearlyInr },
    latestBannerImageUrl: { type: String, default: '' },
    latestBannerMobileImageUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

const SubscriptionConfig = mongoose.model('SubscriptionConfig', subscriptionConfigSchema);

export async function getSubscriptionPricing() {
  const doc = await SubscriptionConfig.findOne({ key: 'default' }).lean();
  if (!doc) return { ...DEFAULT_PRICING, latestBannerImageUrl: '', latestBannerMobileImageUrl: '' };
  return {
    monthlyInr: Number(doc.monthlyInr) || DEFAULT_PRICING.monthlyInr,
    quarterlyInr: Number(doc.quarterlyInr) || DEFAULT_PRICING.quarterlyInr,
    yearlyInr: Number(doc.yearlyInr) || DEFAULT_PRICING.yearlyInr,
    latestBannerImageUrl: doc.latestBannerImageUrl || '',
    latestBannerMobileImageUrl: doc.latestBannerMobileImageUrl || '',
  };
}

export default SubscriptionConfig;
