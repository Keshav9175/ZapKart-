import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiParam, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { z, type ZodObject, type ZodType } from 'zod';

/*
 * Swagger helpers. The same Zod schema that checks a request also draws it in the docs,
 * so the docs can never say something different from what the code accepts.
 */

/** A Zod schema as the JSON shape Swagger understands (OpenAPI 3.0). */
export const toOpenApi = (schema: ZodType, io: 'input' | 'output' = 'output') =>
  z.toJSONSchema(schema, { target: 'openapi-3.0', io, unrepresentable: 'any' }) as Record<string, unknown>;

/** Every error the API sends has this shape. */
export const errorSchema = z.object({
  code: z.string().meta({ example: 'INVALID_INPUT' }),
  message: z.string().meta({ example: 'Enter a valid email' }),
  field: z.string().optional().meta({ description: 'The form field the message belongs to, when there is one.' }),
});

/** The request body, drawn from the Zod schema that checks it. */
export const ApiBodyFrom = (schema: ZodType, description?: string) =>
  ApiBody({ schema: toOpenApi(schema, 'input'), description });

/** One query parameter per field of a Zod object. */
export const ApiQueryFrom = (schema: ZodObject) =>
  applyDecorators(
    ...Object.entries(schema.shape).map(([name, field]) =>
      ApiQuery({
        name,
        required: !(field as ZodType).safeParse(undefined).success,
        schema: toOpenApi(field as ZodType, 'input'),
        description: (field as ZodType).description,
      }),
    ),
  );

/** A path parameter, like :slug in /products/:slug. */
export const ApiPathParam = (name: string, description: string, example?: string | number) =>
  ApiParam({ name, description, example });

/** The success answer, drawn from a Zod schema. */
export const ApiOk = (schema: ZodType, description = 'Success', status = 200) =>
  ApiResponse({ status, description, schema: toOpenApi(schema, 'output') });

/** A success answer with no body (204). */
export const ApiNoContent = (description = 'Done. No body.') => ApiResponse({ status: 204, description });

/**
 * Error answers. Each entry: [status, "CODE_A, CODE_B: when it happens"].
 * Example: @ApiErrors([404, 'NO_PRODUCT: no live product with this slug'])
 */
export const ApiErrors = (...errors: [status: number, description: string][]) =>
  applyDecorators(
    ...errors.map(([status, description]) => ApiResponse({ status, description, schema: toOpenApi(errorSchema) })),
  );
