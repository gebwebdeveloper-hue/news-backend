const RESEND_API_URL = 'https://api.resend.com/emails';

function getFromEmail() {
  return process.env.RESEND_FROM_EMAIL || 'Lekhak Darpan <noreply@lekhakdarpan.in>';
}

function getAdminEmails() {
  const raw = process.env.CONTACT_ADMIN_EMAIL || 'Lekhakdarpan@gmail.com,kiransamanta88@gmail.com';
  return raw
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailLayout(title, bodyHtml) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#faf6ef; padding:24px; color:#1c150e;">
      <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e6dac6; border-top:4px solid #8b0c10; border-radius:10px; padding:28px;">
        <div style="margin-bottom:16px;">
          <strong style="font-size:18px; color:#8b0c10;">লেখক দর্পণ | Lekhak Darpan</strong>
        </div>
        <h2 style="margin:0 0 14px; font-size:20px; color:#1c150e;">${escapeHtml(title)}</h2>
        <div style="font-size:14.5px; line-height:1.65; color:#3d2f22;">
          ${bodyHtml}
        </div>
        <hr style="border:none; border-top:1px solid #efe6d8; margin:24px 0 14px;" />
        <p style="margin:0; font-size:12px; color:#7a6754;">
          সাহিত্যের আলোয়, সৃষ্টির আয়নায় — লেখক দর্পণ (Lekhak Darpan)
        </p>
      </div>
    </div>
  `;
}

export async function sendEmail({ to, subject, html, text, replyTo }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[email] RESEND_API_KEY is not configured; skipping email send.');
    return { ok: false, error: 'RESEND_API_KEY not configured' };
  }

  try {
    const payload = {
      from: getFromEmail(),
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      ...(text ? { text } : {}),
      ...(replyTo ? { reply_to: replyTo } : {}),
    };

    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[email] Resend API error:', res.status, data);
      return { ok: false, error: data.message || `Resend HTTP ${res.status}` };
    }
    return { ok: true, id: data.id };
  } catch (err) {
    console.error('[email] Failed to send email:', err.message);
    return { ok: false, error: err.message };
  }
}

export async function sendWelcomeEmail({ to, name }) {
  const safeName = escapeHtml(name || 'Reader');
  return sendEmail({
    to,
    subject: 'Welcome to Lekhak Darpan | লেখক দর্পণে স্বাগতম',
    html: wrapEmailLayout(
      'Welcome to Lekhak Darpan!',
      `
        <p>Dear ${safeName},</p>
        <p>Thank you for joining <strong>Lekhak Darpan</strong> — our monthly Bengali literary magazine.</p>
        <p>You can now sign in anytime to subscribe and read our monthly editions and archives.</p>
      `
    ),
  });
}

export async function sendSubscriptionReceiptEmail({ to, name, plan, amountInr, paymentId, expiresAt }) {
  const safeName = escapeHtml(name || 'Reader');
  const planLabels = {
    monthly: 'Monthly Subscription (30 days)',
    quarterly: 'Quarterly Subscription (90 days)',
    yearly: 'Yearly Subscription (365 days)',
    single: 'Single Edition First-Page Preview',
  };
  const planLabel = planLabels[plan] || escapeHtml(plan);
  const expiryStr = expiresAt
    ? new Date(expiresAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

  return sendEmail({
    to,
    subject: `Subscription Confirmed — ₹${amountInr} | Lekhak Darpan`,
    html: wrapEmailLayout(
      'Subscription Confirmed',
      `
        <p>Dear ${safeName},</p>
        <p>Your payment has been verified and your subscription is now active.</p>
        <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:14px;">
          <tr><td style="padding:6px 0; color:#6b523b;">Plan</td><td style="padding:6px 0; font-weight:700;">${planLabel}</td></tr>
          <tr><td style="padding:6px 0; color:#6b523b;">Amount Paid</td><td style="padding:6px 0; font-weight:700;">₹${escapeHtml(amountInr)}</td></tr>
          <tr><td style="padding:6px 0; color:#6b523b;">Payment ID</td><td style="padding:6px 0; font-family:monospace;">${escapeHtml(paymentId)}</td></tr>
          <tr><td style="padding:6px 0; color:#6b523b;">Valid Until</td><td style="padding:6px 0; font-weight:700;">${escapeHtml(expiryStr)}</td></tr>
        </table>
        <p>Enjoy reading all monthly editions and archives on Lekhak Darpan!</p>
      `
    ),
  });
}

export async function sendPasswordResetEmail({ to, name, code }) {
  const safeName = escapeHtml(name || 'Reader');
  return sendEmail({
    to,
    subject: 'Password Reset Code | Lekhak Darpan',
    html: wrapEmailLayout(
      'Reset Your Password',
      `
        <p>Dear ${safeName},</p>
        <p>Use the verification code below to reset your Lekhak Darpan password. This code expires in <strong>15 minutes</strong>.</p>
        <div style="margin:18px 0; padding:14px 18px; background:#fbf5e8; border:1px dashed #8b0c10; border-radius:8px; text-align:center; font-size:26px; font-weight:800; letter-spacing:6px; color:#8b0c10;">
          ${escapeHtml(code)}
        </div>
        <p style="font-size:13px; color:#6b523b;">If you did not request a password reset, you can safely ignore this email.</p>
      `
    ),
  });
}

export async function sendEmailVerificationOtp({ to, name, code }) {
  const safeName = escapeHtml(name || 'Reader');
  return sendEmail({
    to,
    subject: 'Email Verification OTP | Lekhak Darpan',
    html: wrapEmailLayout(
      'Verify Your Email Address',
      `
        <p>Dear ${safeName},</p>
        <p>Thank you for signing in to <strong>Lekhak Darpan</strong>. Enter the 6-digit OTP below to verify your email address. This code expires in <strong>15 minutes</strong>.</p>
        <div style="margin:18px 0; padding:14px 18px; background:#fbf5e8; border:1px dashed #8b0c10; border-radius:8px; text-align:center; font-size:26px; font-weight:800; letter-spacing:6px; color:#8b0c10;">
          ${escapeHtml(code)}
        </div>
        <p style="font-size:13px; color:#6b523b;">If you did not create an account on Lekhak Darpan, you can safely ignore this email.</p>
      `
    ),
  });
}

export async function sendContactOrInquiryEmail({ type = 'Advertise Inquiry', name, contact, placement, message }) {
  const trimmedContact = String(contact || '').trim();
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);

  const placementLabels = {
    banner: 'Digital Banner Spot',
    sidebar: 'In-Article & Sidebar Card',
    print: 'Print & E-Magazine Page',
  };
  const placementLabel = placementLabels[placement] || placement || '—';

  const adminEmails = getAdminEmails();
  const adminPromise = sendEmail({
    to: adminEmails,
    replyTo: isEmail ? trimmedContact : undefined,
    subject: `[Lekhak Darpan] ${type} from ${name}`,
    html: wrapEmailLayout(
      type,
      `
        <p><strong>Name / Organization:</strong> ${escapeHtml(name)}</p>
        <p><strong>Contact:</strong> ${escapeHtml(trimmedContact)}</p>
        ${placement ? `<p><strong>Placement:</strong> ${escapeHtml(placementLabel)}</p>` : ''}
        <p><strong>Message:</strong></p>
        <p style="white-space:pre-line; background:#fbf5e8; padding:12px; border-radius:8px;">${escapeHtml(message || '—')}</p>
      `
    ),
  });

  const userPromise = isEmail
    ? sendEmail({
        to: trimmedContact,
        subject: 'We Received Your Advertising Inquiry | Lekhak Darpan',
        html: wrapEmailLayout(
          'Advertising Inquiry Received',
          `
            <p>Dear ${escapeHtml(name)},</p>
            <p>Thank you for reaching out to <strong>Lekhak Darpan</strong> regarding advertising. Our team has received your inquiry and will get back to you shortly.</p>
            <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:14px;">
              <tr><td style="padding:6px 0; color:#6b523b;">Placement</td><td style="padding:6px 0; font-weight:700;">${escapeHtml(placementLabel)}</td></tr>
              <tr><td style="padding:6px 0; color:#6b523b;">Details</td><td style="padding:6px 0;">${escapeHtml(message || '—')}</td></tr>
            </table>
            <p style="font-size:13px; color:#6b523b;">For urgent queries, you can also reply directly or write to ${escapeHtml(adminEmails[0] || 'Lekhakdarpan@gmail.com')}.</p>
          `
        ),
      })
    : Promise.resolve({ ok: true, skipped: true });

  const [adminRes, userRes] = await Promise.all([adminPromise, userPromise]);
  return { ok: adminRes.ok, adminRes, userRes };
}

export async function sendWritingSubmissionEmail({ name, email, phone, category, title, content }) {
  const categoryLabels = {
    story: 'Story (গল্প)',
    poem: 'Poem (কবিতা)',
    essay: 'Essay / Article (প্রবন্ধ)',
    novel: 'Novel / Serial (উপন্যাস)',
    other: 'Other (অন্যান্য)',
  };
  const categoryLabel = categoryLabels[category] || category || '—';
  const adminEmails = getAdminEmails();

  const adminPromise = sendEmail({
    to: adminEmails,
    replyTo: email,
    subject: `[Lekhak Darpan] Writing Submission: ${title} — by ${name}`,
    html: wrapEmailLayout(
      'New Writing Submission',
      `
        <p><strong>Author:</strong> ${escapeHtml(name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
        ${phone ? `<p><strong>Phone:</strong> ${escapeHtml(phone)}</p>` : ''}
        <p><strong>Category:</strong> ${escapeHtml(categoryLabel)}</p>
        <p><strong>Title:</strong> ${escapeHtml(title)}</p>
        <p><strong>Piece / Content:</strong></p>
        <div style="white-space:pre-line; background:#fbf5e8; padding:14px; border-radius:8px; border:1px solid #e6dac6;">${escapeHtml(content)}</div>
      `
    ),
  });

  const userPromise = sendEmail({
    to: email,
    subject: `We Received Your Writing: "${title}" | Lekhak Darpan`,
    html: wrapEmailLayout(
      'Writing Submission Received',
      `
        <p>Dear ${escapeHtml(name)},</p>
        <p>Thank you for submitting your writing to <strong>Lekhak Darpan</strong>. Our editorial team has received your piece and will review it soon.</p>
        <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:14px;">
          <tr><td style="padding:6px 0; color:#6b523b;">Title</td><td style="padding:6px 0; font-weight:700;">${escapeHtml(title)}</td></tr>
          <tr><td style="padding:6px 0; color:#6b523b;">Category</td><td style="padding:6px 0;">${escapeHtml(categoryLabel)}</td></tr>
        </table>
        <p style="font-size:13px; color:#6b523b;">For any questions, you can reply to this email or write to ${escapeHtml(adminEmails[0] || 'Lekhakdarpan@gmail.com')}.</p>
      `
    ),
  });

  const [adminRes, userRes] = await Promise.all([adminPromise, userPromise]);
  return { ok: adminRes.ok && userRes.ok, adminRes, userRes };
}

export async function sendNewsletterConfirmationEmail({ to }) {
  return sendEmail({
    to,
    subject: 'Subscribed to Lekhak Darpan Newsletter',
    html: wrapEmailLayout(
      'Newsletter Subscription Confirmed',
      `
        <p>Thank you for subscribing to the <strong>Lekhak Darpan</strong> newsletter!</p>
        <p>You will receive updates whenever new monthly literary editions and special issues are published.</p>
      `
    ),
  });
}
