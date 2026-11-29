// Nodemailer transport, configured entirely from environment variables so no
// credentials live in the code. See .env.example for the full list.

import nodemailer, { type Transporter } from 'nodemailer';
import { EMAIL } from '@/lib/constants';

let cached: Transporter | null = null;

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function getTransport(): Transporter {
  if (cached) return cached;
  const port = Number(process.env.SMTP_PORT || 587);
  cached = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // true for port 465 (implicit TLS); false for 587 (STARTTLS, upgraded automatically)
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    // On 587 (Microsoft 365, Outlook) refuse to send unless the connection is encrypted.
    requireTLS: port === 587,
    tls: { minVersion: 'TLSv1.2' },
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return cached;
}

/** Address the emails are sent from, e.g. "A/V DAVEY Website <website@avdavey.com>". */
export function fromAddress(): string {
  return process.env.MAIL_FROM || `"A/V DAVEY Website" <${process.env.SMTP_USER}>`;
}

/** Where new form submissions are delivered. Comma-separate for several people. */
export function teamInbox(): string {
  return process.env.MAIL_TO || EMAIL;
}

export function sendConfirmations(): boolean {
  return process.env.MAIL_SEND_CONFIRMATION !== 'false';
}

/**
 * Turns common SMTP rejections into a plain-English hint for the server logs,
 * so a setup problem can be fixed without guessing.
 */
export function smtpHint(err: unknown): string {
  const msg = String((err as { response?: string; message?: string })?.response || (err as Error)?.message || err);
  if (/5\.7\.139|SmtpClientAuthentication is disabled/i.test(msg))
    return 'Microsoft 365: Authenticated SMTP is turned off. Turn it on for this mailbox (Microsoft 365 admin > Users > Active users > the mailbox > Mail > Manage email apps > Authenticated SMTP) and check it is not disabled for the whole organization.';
  if (/5\.7\.30|Basic authentication is not supported/i.test(msg))
    return 'Microsoft 365: password (Basic) sign-in for SMTP is switched off for this organization. An admin must re-enable SMTP AUTH Basic authentication, or the site needs to move to a sending service or OAuth.';
  if (/535|5\.7\.3|Authentication unsuccessful|Invalid login/i.test(msg))
    return 'Sign-in rejected: check SMTP_USER and SMTP_PASS. With Microsoft 365, Security Defaults or multi-factor sign-in also block password-based SMTP.';
  if (/SendAsDenied|5\.7\.60|not allowed to send as/i.test(msg))
    return 'The mailbox is not allowed to send as MAIL_FROM. Set MAIL_FROM to the same address as SMTP_USER.';
  if (/ETIMEDOUT|ECONNECTION|ESOCKET|ENOTFOUND/i.test(msg))
    return 'Could not reach the mail server: check SMTP_HOST (smtp.office365.com) and SMTP_PORT (587).';
  return '';
}
