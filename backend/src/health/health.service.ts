import { Inject, Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Connection } from 'mongoose';
import { MYSQL } from '../database/mysql.provider.js';

@Injectable()
export class HealthService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectConnection() private readonly mongo: Connection,
  ) {}

  async isMysqlUp(): Promise<boolean> {
    try {
      await this.db.raw('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  // "ping" is MongoDB's smallest question, like SELECT 1 for MySQL.
  async isMongoUp(): Promise<boolean> {
    try {
      await this.mongo.db?.admin().ping();
      return this.mongo.readyState === 1; // 1 = connected
    } catch {
      return false;
    }
  }
}
