import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { validateEnv } from './config/env.validation';
import { MailModule } from './mail/mail.module';
import { SmsModule } from './sms/sms.module';
import { OriginCheckGuard } from './common/guards/origin-check.guard';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { BusinessesModule } from './businesses/businesses.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { ProductsModule } from './products/products.module';
import { CartModule } from './cart/cart.module';
import { OrdersModule } from './orders/orders.module';
import { WorkshopsModule } from './workshops/workshops.module';
import { ShopRoutesModule } from './shoproutes/shoproutes.module';
import { FollowersModule } from './followers/followers.module';
import { FavoritesModule } from './favorites/favorites.module';
import { AddressesModule } from './addresses/addresses.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PaymentsModule } from './payments/payments.module';
import { AdminModule } from './admin/admin.module';
import { ViewsModule } from './views/views.module';
import { VisualSearchModule } from './visual-search/visual-search.module';
import { ShopRegistrationsModule } from './shop-registrations/shop-registrations.module';
import { MediaModule } from './media/media.module';
import { FinanceModule } from './finance/finance.module';
import { ReturnsModule } from './returns/returns.module';
import { ChatModule } from './chat/chat.module';
import { EmployeesModule } from './employees/employees.module';
import { PrivacyModule } from './privacy/privacy.module';
import { TranslationModule } from './translation/translation.module';
import { GuestModule } from './guest/guest.module';
import { ReviewsModule } from './reviews/reviews.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // .env.local (git-ignored, local overrides) wins over .env; missing files are skipped.
      envFilePath: ['.env.local', '.env'],
      validate: validateEnv,
    }),
    MailModule,
    SmsModule,
    TranslationModule,
    MediaModule,
    FinanceModule,
    ReturnsModule,
    ChatModule,
    EmployeesModule,
    PrivacyModule,
    GuestModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    UsersModule,
    BusinessesModule,
    SubscriptionsModule,
    ProductsModule,
    CartModule,
    OrdersModule,
    WorkshopsModule,
    ShopRoutesModule,
    FollowersModule,
    ReviewsModule,
    FavoritesModule,
    AddressesModule,
    NotificationsModule,
    PaymentsModule,
    AdminModule,
    ShopRegistrationsModule,
    ViewsModule,
    VisualSearchModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: OriginCheckGuard }],
})
export class AppModule {}
