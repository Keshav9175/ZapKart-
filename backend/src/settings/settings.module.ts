import { Global, Module } from '@nestjs/common';
import { AdminSettingsController, PublicSettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

/** Global: carts and orders read the fees from SettingsService. */
@Global()
@Module({
  controllers: [PublicSettingsController, AdminSettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
