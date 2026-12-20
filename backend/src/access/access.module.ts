import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AccessService } from './access.service.js';
import { StaffAuthGuard } from './staff-auth.guard.js';

/** Global: every admin module can use @AdminRoute(), @Can() and @CurrentStaff() without importing anything. */
@Global()
@Module({
  imports: [AuthModule], // for TokensService
  providers: [AccessService, StaffAuthGuard],
  exports: [AccessService, StaffAuthGuard, AuthModule],
})
export class AccessModule {}
