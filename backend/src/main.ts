import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';

const app = await NestFactory.create(AppModule);
const config: ConfigService<Env, true> = app.get(ConfigService);

app.setGlobalPrefix('api/v1');
app.enableShutdownHooks();
app.use(cookieParser()); // read cookies, like the login refresh cookie

// Let only our own websites (CLIENT_URLS in .env) call this API from a browser.
app.enableCors({
  origin: config.get('CLIENT_URLS', { infer: true }),
  credentials: true, // let the browser send and receive the login cookie
});

const port = config.get('PORT', { infer: true });
await app.listen(port);
console.log(`API running on http://localhost:${port}/api/v1`);