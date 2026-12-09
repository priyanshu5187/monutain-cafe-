import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import nodemailer from 'nodemailer';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'nikhilcn637@gmail.com';
const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGINS || 'http://localhost:5500,http://127.0.0.1:5500')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    // Requests without an Origin header are typically health checks or server-to-server calls.
    if (!origin || FRONTEND_ORIGINS.includes(origin)) return callback(null, true);
    return callback(new Error('This website origin is not allowed to use the enquiry API.'));
  },
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));
app.use(express.json({ limit: '15kb' }));

const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many enquiries have been submitted from this network. Please try again later.'
  }
});

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function getMailer() {
  const user = process.env.SMTP_USER;
  const appPassword = (process.env.SMTP_APP_PASSWORD || '').replace(/\s/g, '');
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = String(process.env.SMTP_SECURE || (port === 465)).toLowerCase() === 'true';

  if (!user || !appPassword) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass: appPassword },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'pahado-cafe-email-api' });
});

app.post('/api/enquiries', enquiryLimiter, async (req, res) => {
  // Honeypot: bots often fill hidden fields. Silently accept without emailing.
  if (cleanText(req.body?.website, 200)) {
    return res.status(200).json({ success: true, referenceNumber: 'RECEIVED' });
  }

  const name = cleanText(req.body?.name, 100);
  const mobile = cleanText(req.body?.mobile, 30);
  const email = cleanText(req.body?.email, 254).toLowerCase();
  const message = cleanText(req.body?.message, 5000);

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const mobileDigits = mobile.replace(/\D/g, '');

  if (name.length < 2 || !mobile || mobileDigits.length < 10 || mobileDigits.length > 15 || !emailPattern.test(email) || message.length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a valid name, mobile number, email address and enquiry message.'
    });
  }

  const mailer = getMailer();
  if (!mailer) {
    console.error('Email is not configured: SMTP_USER or SMTP_APP_PASSWORD is missing.');
    return res.status(503).json({
      success: false,
      message: 'The email service is not configured yet. Please contact the restaurant by email or WhatsApp.'
    });
  }

  const referenceNumber = `ENQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const submittedAt = new Date().toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short'
  });
  const subject = `New Customer Enquiry - Pahado Ki Kuch Alag Hi Baat Hai (${referenceNumber})`;
  const text = [
    'A new customer enquiry was submitted from the restaurant website.',
    '',
    `Enquiry Reference: ${referenceNumber}`,
    `Submitted At: ${submittedAt} (IST)`,
    `Customer Name: ${name}`,
    `Mobile Number: ${mobile}`,
    `Email Address: ${email}`,
    '',
    'Customer Message:',
    message
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#183d2e;max-width:680px">
      <h2 style="color:#123D2B">New Customer Enquiry</h2>
      <p>A new enquiry was submitted through the Pahado Ki Kuch Alag Hi Baat Hai website.</p>
      <table cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%">
        <tr><td style="background:#f8f2e6"><strong>Reference</strong></td><td>${escapeHtml(referenceNumber)}</td></tr>
        <tr><td style="background:#f8f2e6"><strong>Submitted</strong></td><td>${escapeHtml(submittedAt)} IST</td></tr>
        <tr><td style="background:#f8f2e6"><strong>Name</strong></td><td>${escapeHtml(name)}</td></tr>
        <tr><td style="background:#f8f2e6"><strong>Mobile</strong></td><td>${escapeHtml(mobile)}</td></tr>
        <tr><td style="background:#f8f2e6"><strong>Email</strong></td><td>${escapeHtml(email)}</td></tr>
      </table>
      <h3 style="color:#123D2B">Customer Message</h3>
      <div style="white-space:pre-wrap;background:#f8f2e6;padding:16px;border-radius:8px">${escapeHtml(message)}</div>
    </div>`;

  try {
    const info = await mailer.sendMail({
      from: `Pahado Website <${process.env.SMTP_USER}>`,
      to: OWNER_EMAIL,
      replyTo: email,
      subject,
      text,
      html
    });

    console.info(`Enquiry ${referenceNumber} handed to SMTP. Message ID: ${info.messageId}`);
    return res.status(200).json({ success: true, referenceNumber });
  } catch (error) {
    console.error('Enquiry email delivery failed:', error?.message || error);
    return res.status(502).json({
      success: false,
      message: 'We could not send your enquiry right now. Please try again in a few minutes or contact us by email.'
    });
  }
});

app.use((error, _req, res, _next) => {
  if (error?.message?.includes('origin is not allowed')) {
    return res.status(403).json({ success: false, message: 'This website is not allowed to submit enquiries.' });
  }
  console.error('API error:', error?.message || error);
  return res.status(500).json({ success: false, message: 'An unexpected server error occurred.' });
});

app.listen(PORT, () => {
  console.info(`Pahado enquiry API listening on port ${PORT}`);
  if (!process.env.SMTP_USER || !process.env.SMTP_APP_PASSWORD) {
    console.warn('Email is not configured. Set SMTP_USER and SMTP_APP_PASSWORD before accepting live enquiries.');
  }
});
