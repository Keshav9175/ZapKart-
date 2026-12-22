import { Module } from '@nestjs/common';
import { CustomersAdminController } from './customers-admin.controller.js';
import { CustomersAdminService } from './customers-admin.service.js';
import { CustomersService } from './customers.service.js';

@Module({
  controllers: [CustomersAdminController],
  providers: [CustomersService, CustomersAdminService],
  exports: [CustomersService], // so the auth module can find and create shoppers
})
export class CustomersModule {}
