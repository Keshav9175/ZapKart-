import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import { onVercel } from '../common/jobs.js';
import type { Env } from '../config/env.js';

/** An alert: a few lines of news and one button. */
export interface AlertMail { subject: string; intro: string; lines: { text: string; link?: string }[]; action: string; link: string }

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Sends emails through Gmail. Every email the backend sends goes through here. */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger('Mail');
  private readonly from: string;
  private readonly gmail: Transporter;
  private readonly onlyLog: boolean;

  constructor(config: ConfigService<Env, true>) {
    const user = config.get('GMAIL_USER', { infer: true });
    this.from = `"ZapKart" <${user}>`;
    this.onlyLog = config.get('MAIL_DELIVERY', { infer: true }) === 'log';
    // One connection setup for the whole app. "service: gmail" fills in Gmail's server and port.
    this.gmail = createTransport({
      service: 'gmail',
      auth: { user, pass: config.get('GMAIL_APP_PASSWORD', { infer: true }) },
    });
  }

  /** At start-up: log in to Gmail once, so a wrong password shows now and not when a shopper waits for a code. */
  async onModuleInit() {
    if (this.onlyLog) return this.logger.warn('MAIL_DELIVERY=log: emails are printed here, not sent');
    if (onVercel) return; // the API starts again many times a day there: don't make visitors wait for this
    try {
      await this.gmail.verify();
      this.logger.log('Connected to Gmail');
    } catch (error) {
      this.logger.error(`Gmail login failed: ${(error as Error).message}. Check GMAIL_USER and GMAIL_APP_PASSWORD in .env`);
    }
  }

  /** A 6-digit code. `what`: "login code", "code to change your email". Throws if Gmail refuses. */
  async sendCode(to: string, code: string, what: string): Promise<void> {
    await this.deliver({
      from: this.from,
      to,
      subject: `${code} is your ZapKart code`,
      // Plain text for every mail app, HTML for the ones that show it.
      text: `Your ZapKart ${what} is ${code}.\nIt works for 10 minutes. Never share it with anyone.\n\nDidn't ask for it? You can ignore this email.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1d2319">
          <h2 style="margin:0 0 16px;color:#2c7a20">ZapKart</h2>
          <p style="margin:0 0 8px">Your ${what} is</p>
          <p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
          <p style="margin:0 0 8px">It works for 10 minutes. Never share it with anyone.</p>
          <p style="margin:0;color:#5f6658;font-size:13px">Didn't ask for it? You can ignore this email.</p>
        </div>`,
    });
  }

  /** Tells the old email that the account moved to a new one. */
  async sendEmailChanged(to: string): Promise<void> {
    const text = 'The email of your ZapKart account was just changed, so we will not write to this address any more.';
    const after = "Wasn't you? Contact ZapKart support right away.";
    await this.deliver({
      from: this.from,
      to,
      subject: 'Your ZapKart email was changed',
      text: `${text}\n\n${after}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1d2319">
          <h2 style="margin:0 0 16px;color:#2c7a20">ZapKart</h2>
          <p style="margin:0 0 12px">${text}</p>
          <p style="margin:0;color:#5f6658;font-size:13px">${after}</p>
        </div>`,
    });
  }

  /** "You're invited to ZapKart admin": a link to set a password. Throws if Gmail refuses. */
  async sendStaffInvite(to: string, name: string, invitedBy: string, link: string): Promise<void> {
    await this.sendLink(to, {
      subject: 'You are invited to the ZapKart admin panel',
      intro: `Hi ${name}, ${invitedBy} invited you to the ZapKart admin panel.`,
      action: 'Set your password',
      link,
      after: 'This link works for 7 days.',
    });
  }

  /** "Forgot password?": a link to choose a new one. Throws if Gmail refuses. */
  async sendPasswordReset(to: string, name: string, link: string): Promise<void> {
    await this.sendLink(to, {
      subject: 'Reset your ZapKart admin password',
      intro: `Hi ${name}, someone asked to reset the password of your ZapKart admin account.`,
      action: 'Choose a new password',
      link,
      after: "This link works for 1 hour. Didn't ask for it? Ignore this email: your password stays the same.",
    });
  }

  private async sendLink(to: string, mail: { subject: string; intro: string; action: string; link: string; after: string }) {
    await this.deliver({
      from: this.from,
      to,
      subject: mail.subject,
      text: `${mail.intro}\n\n${mail.action}: ${mail.link}\n\n${mail.after}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1d2319">
          <h2 style="margin:0 0 16px;color:#2c7a20">ZapKart</h2>
          <p style="margin:0 0 20px">${escape(mail.intro)}</p>
          <p style="margin:0 0 20px"><a href="${escape(mail.link)}" style="background:#2c7a20;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${escape(mail.action)}</a></p>
          <p style="margin:0;color:#5f6658;font-size:13px">${escape(mail.after)}</p>
        </div>`,
    });
  }

  /** News for the team: late orders, empty shelves, refunds, the daily summary. Throws if Gmail refuses. */
  async sendAlert(to: string, mail: AlertMail): Promise<void> {
    const after = 'You get this because alerts are on in ZapKart Admin, Settings, Alerts.';
    const text = `${mail.intro}\n\n${mail.lines.map((l) => `- ${l.text}`).join('\n')}\n\n${mail.action}: ${mail.link}\n\n${after}`;
    if (this.onlyLog) this.logger.log(text);
    // Made-up addresses (sample staff) can't get mail: sending would only bounce back
    else if (/\.(example|test|invalid)$/i.test(to)) return;
    await this.deliver({
      from: this.from,
      to,
      subject: mail.subject,
      text,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1d2319">
          <h2 style="margin:0 0 16px;color:#2c7a20">ZapKart</h2>
          <p style="margin:0 0 12px">${escape(mail.intro)}</p>
          <ul style="margin:0 0 20px;padding-left:20px;line-height:1.7">${mail.lines.map((l) => `<li>${l.link ? `<a href="${escape(l.link)}" style="color:#2c7a20">${escape(l.text)}</a>` : escape(l.text)}</li>`).join('')}</ul>
          <p style="margin:0 0 20px"><a href="${escape(mail.link)}" style="background:#2c7a20;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${escape(mail.action)}</a></p>
          <p style="margin:0;color:#5f6658;font-size:13px">${after}</p>
        </div>`,
    });
  }

  /** Sends one email, or only prints it when MAIL_DELIVERY=log. */
  private async deliver(mail: { from: string; to: string; subject: string; text: string; html: string }) {
    if (this.onlyLog) {
      this.logger.log(`[not sent] To ${mail.to}: ${mail.subject}`);
      return;
    }
    await this.gmail.sendMail(mail);
  }
}
