import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module.js';
import { RolesController } from './roles.controller.js';
import { RolesService } from './roles.service.js';
import { StaffAuthController } from './staff-auth.controller.js';
import { StaffAuthService } from './staff-auth.service.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [UploadsModule],
  controllers: [StaffAuthController, StaffController, RolesController],
  providers: [StaffAuthService, StaffService, RolesService],
  exports: [StaffService],
})
export class StaffModule {}
