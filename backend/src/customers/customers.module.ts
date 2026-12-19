import { Module } from '@nestjs/common';
import { CustomersService } from './customers.service.js';

@Module({
  providers: [CustomersService],
  exports: [CustomersService], // so the auth module can find and create shoppers
})
export class CustomersModule {}
