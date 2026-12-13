import crypto from 'crypto';
import express from 'express';
import Razorpay from 'razorpay';
import Purchase from '../models/Purchase.js';
import Newspaper from '../models/Newspaper.js';
import { getSubscriptionPricing } from '../models/SubscriptionConfig.js';
import { requireAuth } from '../middleware/auth.js';
import { sendSubscriptionReceiptEmail } from '../utils/email.js';

const router = express.Router();

const PLAN_DURATION_DAYS = {
  monthly: 30,
  quarterly: 90,
  yearly: 365,
};

const PLAN_PRICING_KEYS = {
  monthly: 'monthlyInr',
  quarterly: 'quarterlyInr',
  yearly: 'yearlyInr',
};

router.get('/plans', async (_req, res) => {
  try {
    const pricing = await getSubscriptionPricing();
    return res.json(pricing);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load subscription plans' });
  }
});

function getRazorpayClient() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

router.post('/create-order', requireAuth, async (req, res) => {
  try {
    const { plan, newspaperDate } = req.body;
    let amountInr = 0;
    let dateRef = null;

    if (plan === 'single') {
      if (!newspaperDate || !/^\d{4}-\d{2}-\d{2}$/.test(newspaperDate)) {
        return res.status(400).json({ error: 'Valid newspaperDate (YYYY-MM-DD) is required for first-page preview' });
      }
      const paperExists = await Newspaper.exists({ date: newspaperDate });
      if (!paperExists) {
        return res.status(404).json({ error: 'No edition exists for this date' });
      }
      amountInr = 2.5;
      dateRef = newspaperDate;
    } else {
      const pricingKey = PLAN_PRICING_KEYS[plan];
      if (!pricingKey) {
        return res.status(400).json({ error: 'Plan must be monthly, quarterly, yearly, or single' });
      }
      const pricing = await getSubscriptionPricing();
      amountInr = pricing[pricingKey];
    }

    const amountPaise = Math.round(amountInr * 100);
    const razorpay = getRazorpayClient();

    const order = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: `ld_${plan}_${Date.now()}`,
      notes: {
        userId: String(req.user._id),
        plan,
        newspaperDate: dateRef || '',
      },
    });

    await Purchase.create({
      userId: req.user._id,
      plan,
      newspaperDate: dateRef,
      amountInr,
      razorpayOrderId: order.id,
      status: 'created',
    });

    return res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      plan,
      newspaperDate: dateRef,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create Razorpay order' });
  }
});

router.post('/verify', requireAuth, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay verification fields' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      await Purchase.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id },
        { status: 'failed' }
      );
      return res.status(400).json({ error: 'Invalid payment signature' });
    }

    const purchase = await Purchase.findOneAndUpdate(
      { razorpayOrderId: razorpay_order_id, userId: req.user._id },
      { razorpayPaymentId: razorpay_payment_id, status: 'paid' },
      { new: true }
    );

    if (!purchase) {
      return res.status(404).json({ error: 'Order not found for user' });
    }

    const durationDays = PLAN_DURATION_DAYS[purchase.plan];
    if (durationDays) {
      const now = new Date();
      const currentExpiry =
        req.user.subscription?.expiresAt && new Date(req.user.subscription.expiresAt) > now
          ? new Date(req.user.subscription.expiresAt)
          : now;
      const newExpiry = new Date(
        currentExpiry.getTime() + durationDays * 24 * 60 * 60 * 1000
      );

      req.user.subscription = {
        active: true,
        plan: `${purchase.plan}_${purchase.amountInr}`,
        startsAt: now,
        expiresAt: newExpiry,
      };
      await req.user.save();
    }

    let emailResult = { ok: false };
    if (req.user?.email) {
      try {
        emailResult = await sendSubscriptionReceiptEmail({
          to: req.user.email,
          name: req.user.name,
          plan: purchase.plan,
          amountInr: purchase.amountInr,
          paymentId: razorpay_payment_id,
          expiresAt: durationDays ? req.user.subscription?.expiresAt : null,
        });
        if (!emailResult?.ok) {
          console.warn('[payments] Confirmation email not sent:', emailResult?.error || 'Unknown error');
        }
      } catch (emailErr) {
        console.warn('[payments] Confirmation email failed:', emailErr?.message || emailErr);
      }
    }

    return res.json({
      verified: true,
      plan: purchase.plan,
      newspaperDate: purchase.newspaperDate,
      hasActiveSubscription: req.user.hasActiveSubscription(),
      subscription: req.user.subscription,
      confirmationEmailSent: Boolean(emailResult?.ok),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Payment verification failed' });
  }
});

export default router;
