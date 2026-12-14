import express from 'express';
import AdvertiseInquiry from '../models/AdvertiseInquiry.js';
import WritingSubmission from '../models/WritingSubmission.js';
import {
  sendContactOrInquiryEmail,
  sendNewsletterConfirmationEmail,
  sendWritingSubmissionEmail,
} from '../utils/email.js';

const router = express.Router();

router.post('/inquiry', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const contact = String(req.body?.contact || '').trim();
    const placement = String(req.body?.placement || '').trim();
    const message = String(req.body?.message || '').trim();
    const type = String(req.body?.type || 'Advertise Inquiry').trim();

    if (!name || !contact) {
      return res.status(400).json({ error: 'Name and contact details are required' });
    }

    const inquiry = await AdvertiseInquiry.create({
      name,
      contact,
      placement: placement || 'banner',
      message,
    });

    const result = await sendContactOrInquiryEmail({
      type,
      name,
      contact,
      placement,
      message,
    });

    return res.status(201).json({
      ok: true,
      inquiry,
      emailSent: result.ok,
      message: 'Inquiry saved and notifications sent',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to submit inquiry' });
  }
});

router.post('/writing', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').toLowerCase().trim();
    const phone = String(req.body?.phone || '').trim();
    const category = String(req.body?.category || 'story').trim();
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();

    if (!name || !email || !title || !content) {
      return res.status(400).json({
        error: 'Name, email, writing title, and content are required',
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const validCategories = ['story', 'poem', 'essay', 'novel', 'other'];
    const safeCategory = validCategories.includes(category) ? category : 'other';

    const submission = await WritingSubmission.create({
      name,
      email,
      phone,
      category: safeCategory,
      title,
      content,
    });

    const emailResult = await sendWritingSubmissionEmail({
      name,
      email,
      phone,
      category: safeCategory,
      title,
      content,
    });

    return res.status(201).json({
      ok: true,
      submission,
      emailSent: emailResult.ok,
      message: 'Writing submitted successfully!',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to submit writing' });
  }
});

router.post('/newsletter', async (req, res) => {
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    const result = await sendNewsletterConfirmationEmail({ to: email });
    if (!result.ok) {
      return res.status(502).json({ error: result.error || 'Failed to send confirmation email' });
    }

    return res.json({ ok: true, message: 'Subscribed to newsletter!' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Newsletter subscription failed' });
  }
});

export default router;
