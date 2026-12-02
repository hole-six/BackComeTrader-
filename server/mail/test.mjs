#!/usr/bin/env node
// Send one test e-mail with the configured Gmail SMTP settings (bypasses the queue so errors show up here).
// Usage: node server/mail/test.mjs you@example.com [--en] [--template=welcome]
import { loadConfig } from '../lib/config.mjs';
import { createSmtpTransport } from './sender.mjs';
import { render, fmtTime, TEMPLATES } from './templates.mjs';

const args = process.argv.slice(2);
const to = args.find((a) => !a.startsWith('--'));
const locale = args.includes('--en') ? 'en' : 'vi';
const template = (args.find((a) => a.startsWith('--template=')) || '--template=test').split('=')[1];

if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
  console.error('Usage: node server/mail/test.mjs you@example.com [--en] [--template=<name>]');
  console.error('Templates: ' + TEMPLATES.join(', '));
  process.exit(2);
}
if (!TEMPLATES.includes(template)) {
  console.error(`Unknown template "${template}". Templates: ${TEMPLATES.join(', ')}`);
  process.exit(2);
}

const config = loadConfig();
console.log(`env file: ${config.envFile} (${config.envFileStatus})`);
if (!config.smtp.configured) {
  console.error('Mail is NOT configured: set SMTP_USER and SMTP_APP_PASSWORD (run `node server/setup.mjs`).');
  process.exit(1);
}

const sample = {
  name: 'BackComTrader', url: config.appOrigin + '/app/dashboard', resetUrl: config.appOrigin + '/app/forgot-password',
  time: fmtTime(Date.now(), locale), ip: '203.0.113.9', device: 'Chrome · Windows', method: 'password',
  amount: 42.1, currency: 'USD', broker: 'Exness', period: '2026-11-01 ~ 2026-11-07', balance: 512.4, status: 'completed',
  network: 'TRC20', subject: 'BackComTrader', body: 'Test message.', smtp: `${config.smtp.host}:${config.smtp.port}`, from: config.smtp.user,
};
const msg = render(template, { locale, origin: config.appOrigin, data: sample });
const transport = createSmtpTransport(config.smtp);
const from = `"${config.smtp.fromName.replace(/"/g, '')}" <${config.smtp.user}>`;

try {
  console.log(`connecting to ${config.smtp.host}:${config.smtp.port} as ${config.smtp.user} ...`);
  await transport.verify();
  const info = await transport.sendMail({ from, to, subject: msg.subject, html: msg.html, text: msg.text });
  console.log(`sent "${msg.subject}" to ${to}: ${info.response || info.messageId}`);
  transport.close();
} catch (e) {
  transport.close();
  console.error(`FAILED: ${e.message}`);
  if (e.code === 'EAUTH' || e.responseCode === 535 || e.responseCode === 534) {
    console.error('Gmail refused the login. Check that SMTP_USER is the full Gmail address and SMTP_APP_PASSWORD is a 16-letter');
    console.error('App Password (myaccount.google.com/apppasswords; 2-Step Verification must be on), not the normal password.');
  } else if (['ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED'].includes(e.code)) {
    console.error('Could not reach the SMTP server. Check the VPS firewall allows outgoing TCP 465 (some hosts block SMTP ports).');
  }
  process.exit(1);
}
