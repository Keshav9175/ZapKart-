import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env.js';

/** Sends emails through Gmail. Every email the backend sends goes through here. */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger('Mail');
  private readonly from: string;
  private readonly gmail: Transporter;

  constructor(config: ConfigService<Env, true>) {
    const user = config.get('GMAIL_USER', { infer: true });
    this.from = `"ZapKart" <${user}>`;
    // One connection setup for the whole app. "service: gmail" fills in Gmail's server and port.
    this.gmail = createTransport({
      service: 'gmail',
      auth: { user, pass: config.get('GMAIL_APP_PASSWORD', { infer: true }) },
    });
  }

  /** At start-up: log in to Gmail once, so a wrong password shows now and not when a shopper waits for a code. */
  async onModuleInit() {
    try {
      await this.gmail.verify();
      this.logger.log('Connected to Gmail');
    } catch (error) {
      this.logger.error(`Gmail login failed: ${(error as Error).message}. Check GMAIL_USER and GMAIL_APP_PASSWORD in .env`);
    }
  }

  /** The 6-digit login code. Throws if Gmail refuses. */
  async sendLoginCode(to: string, code: string): Promise<void> {
    await this.gmail.sendMail({
      from: this.from,
      to,
      subject: `${code} is your ZapKart code`,
      // Plain text for every mail app, HTML for the ones that show it.
      text: `Your ZapKart login code is ${code}.\nIt works for 10 minutes. Never share it with anyone.\n\nDidn't ask for it? You can ignore this email.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1d2319">
          <h2 style="margin:0 0 16px;color:#2c7a20">ZapKart</h2>
          <p style="margin:0 0 8px">Your login code is</p>
          <p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
          <p style="margin:0 0 8px">It works for 10 minutes. Never share it with anyone.</p>
          <p style="margin:0;color:#5f6658;font-size:13px">Didn't ask for it? You can ignore this email.</p>
        </div>`,
    });
  }
}