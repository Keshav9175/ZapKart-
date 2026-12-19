import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Connection } from 'mongoose';
import type { Env } from '../config/env.js';
import { MYSQL, mysqlProvider } from './mysql.provider.js';

@Global()
@Module({
  imports: [
    // MongoDB (Atlas). NestJS waits for this connection before the app starts.
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get('MONGO_URI', { infer: true }),
        serverSelectionTimeoutMS: 10_000, // give up on one try after 10 s
        retryAttempts: 2, // then try 2 more times before stopping the app
        retryDelay: 2_000,
        connectionFactory: (connection: Connection) => {
          new Logger('MongoDB').log(`Connected to MongoDB (database "${connection.name}")`);
          return connection;
        },
      }),
    }),
  ],
  providers: [mysqlProvider],
  exports: [MYSQL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(MYSQL) private readonly db: Knex) {}

  // Close every MySQL connection cleanly when the app stops.
  // (MongooseModule closes the MongoDB connection by itself.)
  async onApplicationShutdown() {
    await this.db.destroy();
  }
}
