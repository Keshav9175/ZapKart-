import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Model } from 'mongoose';
import type { Env } from '../config/env.js';
import { MailService } from '../mail/mail.service.js';
import { Otp } from './otp.schema.js';

const CODE_LIFETIME_MS = 10 * 60_000; // a code works for 10 minutes
const RESEND_AFTER_MS = 30_000; // a new code can be asked for after 30 seconds
const MAX_TRIES = 5;

/** Makes, sends and checks the 6-digit login codes. */
@Injectable()
export class OtpService {
  private readonly logger = new Logger('LoginCode');

  constructor(
    @InjectModel(Otp.name) private readonly otps: Model<Otp>,
    private readonly config: ConfigService<Env, true>,
    private readonly mail: MailService,
  ) {}

  /**
   * Makes a new code and emails it to `email`.
   * `key`: what the code is for. A login code uses the email itself; a profile change has its own key,
   * so a code asked for one thing never works for another. `what` is how the email names it.
   */
  async send(email: string, { key = email, what = 'login code' }: { key?: string; what?: string } = {}) {
    const target = key;
    const now = Date.now();

    // Stop someone pressing "send" again and again.
    const last = await this.otps.findOne({ target }).sort({ createdAt: -1 }).lean();
    const waitMs = last ? last.createdAt.getTime() + RESEND_AFTER_MS - now : 0;
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      throw new HttpException(
        { code: 'TOO_SOON', message: `Wait ${seconds} seconds before asking for a new code.`, retryAfter: seconds },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Only the newest code works.
    await this.otps.deleteMany({ target });
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const saved = await this.otps.create({ target, codeHash: this.hash(target, code), expiresAt: new Date(now + CODE_LIFETIME_MS) });
    await this.deliver(email, code, what, saved._id);

    return { sentTo: hideEmail(email), expiresIn: CODE_LIFETIME_MS / 1000, resendIn: RESEND_AFTER_MS / 1000 };
  }

  /** Throws if the code is wrong, used up or expired. Otherwise deletes it (a code works once). */
  async check(target: string, code: string): Promise<void> {
    // Count this try first, in one step, so two tries at once can't both slip past the limit.
    const otp = await this.otps
      .findOneAndUpdate(
        { target, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_TRIES } },
        { $inc: { attempts: 1 } },
        { sort: { createdAt: -1 }, returnDocument: 'after' },
      )
      .lean();

    if (!otp) {
      const usedUp = await this.otps.exists({ target, expiresAt: { $gt: new Date() } });
      if (usedUp) {
        throw new HttpException(
          { code: 'TOO_MANY_TRIES', field: 'code', message: 'Too many wrong tries. Ask for a new code.' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new BadRequestException({ code: 'CODE_EXPIRED', field: 'code', message: 'This code has expired. Ask for a new one.' });
    }

    const given = Buffer.from(this.hash(target, code));
    const saved = Buffer.from(otp.codeHash);
    // timingSafeEqual: takes the same time for right and wrong codes, so timing gives nothing away.
    if (given.length !== saved.length || !timingSafeEqual(given, saved)) {
      const left = MAX_TRIES - otp.attempts;
      throw new BadRequestException({
        code: 'WRONG_CODE',
        field: 'code',
        message: left > 0 ? 'This code is not right. Check it and try again.' : 'Too many wrong tries. Ask for a new code.',
        triesLeft: left,
      });
    }

    await this.otps.deleteOne({ _id: otp._id });
  }

  /** Throws away the codes of an email whose account is gone. */
  async forget(email: string): Promise<void> {
    await this.otps.deleteMany({ target: email });
  }

  /** HMAC with our secret: even with a copy of the database, nobody can work the codes out. */
  private hash(target: string, code: string): string {
    return createHmac('sha256', this.config.get('JWT_SECRET', { infer: true })).update(`${target}:${code}`).digest('hex');
  }

  private async deliver(email: string, code: string, what: string, otpId: unknown): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) !== 'production') {
      // Development: also print it here, so testing works even while the email is on its way.
      this.logger.warn(`Code for ${email}: ${code} (works for 10 minutes)`);
    }
    try {
      await this.mail.sendCode(email, code, what);
    } catch (error) {
      // The shopper never got it: remove it, so asking again isn't blocked by the 30-second wait.
      await this.otps.deleteOne({ _id: otpId });
      this.logger.error(`Could not email the code to ${email}: ${(error as Error).message}`);
      throw new HttpException(
        { code: 'CANNOT_SEND', message: 'We could not send the code right now. Try again in a minute.' },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}

/** "ke•••@gmail.com": enough for the shopper to recognise, not enough for someone who only knows their number. */
const hideEmail = (email: string) => email.replace(/^(.{1,2})[^@]*/, '$1•••');
