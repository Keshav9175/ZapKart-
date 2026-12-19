import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service.js';

/** @Global: any module can ask for MailService without importing this module. */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}