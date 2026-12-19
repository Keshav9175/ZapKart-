import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Checks a request body against a Zod schema before the controller sees it.
 * Wrong input → 400 { code: 'INVALID_INPUT', message, field }.
 * Use it like: @Body(new ZodPipe(someSchema)) body: SomeType
 */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const issue = result.error.issues[0];
    throw new BadRequestException({
      code: 'INVALID_INPUT',
      message: issue?.message ?? 'Check the details and try again.',
      field: issue?.path.join('.') || undefined,
    });
  }
}
