import { Param } from '@nestjs/common';
import { z } from 'zod';
import { ZodPipe } from './zod.pipe.js';

/** A numeric id from the URL, like :id in /admin/staff/:id. Anything else → 400 INVALID_INPUT. */
export const IdParam = (name = 'id') => Param(name, new ZodPipe(z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER)));

/**
 * Escapes %, _ and \ so text typed in a search box is matched literally by LIKE.
 * Use with .where(column, 'like', likeText(q)), not knex's whereLike (that one adds a case-sensitive collation).
 */
export const likeText = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
