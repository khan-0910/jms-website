// Request handler for POST /api/enquiry, mounted by server/index.mjs
// Emails the enquiry (and any attachment) to the sales inbox. Nothing is stored:
// the file stays in memory for the length of the request and is never written to disk.
import Busboy from 'busboy';
import nodemailer from 'nodemailer';

export const config = { api: { bodyParser: false } };

const MAX_FILE = 4 * 1024 * 1024; // server/index.mjs refuses bodies over 5 MB
const ALLOWED = /\.(pdf|xls|xlsx|doc|docx|jpg|jpeg|png)$/i;
const TYPES = ['Request a quote', 'General enquiry', 'Ship repair'];
const LIMITS = { name: 120, company: 160, email: 200, phone: 40, type: 40, product: 160, message: 5000 };

function parse(req) {
  return new Promise((resolve, reject) => {
    const fields = {}; let file = null; let tooBig = false;
    const bb = Busboy({ headers: req.headers, limits: { fileSize: MAX_FILE, files: 1, fields: 20 } });
    bb.on('field', (k, v) => { if (k in LIMITS || k === 'website' || k === 'started') fields[k] = String(v).slice(0, LIMITS[k] || 100); });
    bb.on('file', (_k, stream, info) => {
      const chunks = [];
      stream.on('data', (c) => chunks.push(c));
      stream.on('limit', () => { tooBig = true; });
      stream.on('end', () => {
        if (info.filename && chunks.length) file = { filename: info.filename.replace(/[^\w.\- ]+/g, '_').slice(0, 120), contentType: info.mimeType, content: Buffer.concat(chunks) };
      });
    });
    bb.on('close', () => resolve({ fields, file, tooBig }));
    bb.on('error', reject);
    req.pipe(bb);
  });
}

export function transport() {
  if (process.env.MAIL_DRY_RUN === '1') return nodemailer.createTransport({ jsonTransport: true });
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_PORT === '465',
    connectionTimeout: 15000, // fail quickly if the host blocks SMTP (Railway does below the Pro plan)
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

const esc = (s = '') => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const send = (res, status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Method not allowed' });
  let data;
  try { data = await parse(req); } catch { return send(res, 400, { ok: false, error: 'Could not read the form.' }); }
  const { fields: f, file, tooBig } = data;

  // Spam checks: hidden honeypot field filled, or submitted faster than a person could.
  const age = Date.now() - Number(f.started || 0);
  if (f.website || !f.started || age < 3000) return send(res, 200, { ok: true });

  const errors = [];
  if (!f.name?.trim()) errors.push('name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email || '')) errors.push('email');
  if (!f.message?.trim()) errors.push('message');
  if (tooBig) errors.push('file too large (max 4 MB)');
  if (file && !ALLOWED.test(file.filename)) errors.push('file type');
  if (errors.length) return send(res, 422, { ok: false, error: 'Please check: ' + errors.join(', ') + '.' });

  const type = TYPES.includes(f.type) ? f.type : 'General enquiry';
  const rows = [['Name', f.name], ['Company', f.company], ['Email', f.email], ['Phone', f.phone], ['Type', type], ['Equipment', f.product]]
    .filter(([, v]) => v && v.trim());
  try {
    await transport().sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: process.env.MAIL_TO || 'sales@jmsgroup.jp',
      replyTo: f.email,
      subject: `[Website] ${type}${f.product ? ' — ' + f.product : ''} — ${f.name}`.slice(0, 200),
      text: rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\n${f.message}`,
      html: `<table>${rows.map(([k, v]) => `<tr><td><b>${k}</b></td><td>${esc(v)}</td></tr>`).join('')}</table><p style="white-space:pre-wrap">${esc(f.message)}</p>`,
      attachments: file ? [file] : [],
    });
  } catch (e) {
    console.error('enquiry send failed:', e.code || e.name); // no personal data in logs
    return send(res, 502, { ok: false, error: 'We could not send your enquiry. Please email sales@jmsgroup.jp.' });
  }
  return send(res, 200, { ok: true });
}
