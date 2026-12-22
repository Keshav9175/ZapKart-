import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { UploadsService } from './uploads/uploads.service.js';
import type { Env } from './config/env.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
const config: ConfigService<Env, true> = app.get(ConfigService);

app.setGlobalPrefix('api/v1');
app.enableShutdownHooks();
// Behind a web server (Caddy on AWS), read the visitor's real address from the header it adds. The rate limits need it.
app.set('trust proxy', config.get('TRUST_PROXY', { infer: true }));

// Security headers on every answer: no framing by other sites, no MIME sniffing, HTTPS hints, and more.
app.use(helmet());
app.use(cookieParser()); // read cookies, like the login refresh cookie

// Uploaded photos at /uploads/products/<name>.webp (outside /api/v1).
app.use('/uploads', app.get(UploadsService).serve());

// Every error leaves the API in the same shape: { code, message, field? }.
app.useGlobalFilters(new AllExceptionsFilter());

// Let only our own websites (CLIENT_URLS in .env) call this API from a browser.
app.enableCors({
  origin: config.get('CLIENT_URLS', { infer: true }),
  credentials: true, // let the browser send and receive the login cookie
});

// API documentation at /api/docs. Off in production (outsiders get no map of the API) unless API_DOCS=on.
const showDocs = (config.get('API_DOCS', { infer: true }) ?? (config.get('NODE_ENV', { infer: true }) === 'production' ? 'off' : 'on')) === 'on';
if (showDocs) {
  const docs = new DocumentBuilder()
    .setTitle('ZapKart API')
    .setDescription(
      [
        'One API for the shopper website and the admin dashboard.',
        '',
        '**Money** is always in paise (₹1 = 100 paise), as whole numbers.',
        '**Errors** always look like `{ "code": "SOME_CODE", "message": "Text to show", "field": "email" }`.',
        '',
        '**Trying routes that need a login:** call a login route first, copy `accessToken` from its answer,',
        'click **Authorize** (top right) and paste it. The refresh cookie is set by the browser on its own.',
      ].join('\n'),
    )
    .setVersion('1')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Shopper: accessToken from /auth/otp/verify.' }, 'shopper')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Staff: accessToken from /admin/auth/login.' }, 'staff')
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, docs), {
    jsonDocumentUrl: 'api/docs.json',
    swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha', operationsSorter: 'method' },
  });
}

const port = config.get('PORT', { infer: true });
await app.listen(port);
console.log(`API running on http://localhost:${port}/api/v1`);
if (showDocs) console.log(`API docs on http://localhost:${port}/api/docs`);
