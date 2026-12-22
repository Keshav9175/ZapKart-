import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { MailModule } from './mail/mail.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { AccessModule } from './access/access.module.js';
import { ActivityModule } from './activity/activity.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { StaffModule } from './staff/staff.module.js';
import { StoresModule } from './stores/stores.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { AddressesModule } from './addresses/addresses.module.js';
import { PlacesModule } from './places/places.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { CouponsModule } from './coupons/coupons.module.js';
import { SupportModule } from './support/support.module.js';
import { PayoutsModule } from './payouts/payouts.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { CartModule } from './cart/cart.module.js';
import { AlertsModule } from './alerts/alerts.module.js';
import { AccountModule } from './account/account.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    // Rate limit for every route: 120 requests a minute from one address.
    // Login routes set their own, stricter limits with @Throttle.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    MailModule,
    HealthModule,
    AuthModule,
    CatalogModule,
    AccessModule,
    ActivityModule,
    SettingsModule,
    StaffModule,
    StoresModule,
    UploadsModule,
    AddressesModule,
    PlacesModule,
    OrdersModule,
    CouponsModule,
    SupportModule,
    PayoutsModule,
    ReportsModule,
    ReviewsModule,
    CartModule,
    AccountModule,
    AlertsModule,
  ],
  controllers: [],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }], // the rate limit runs before every route
})
export class AppModule {}