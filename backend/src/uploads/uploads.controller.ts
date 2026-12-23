import { BadRequestException, Controller, ForbiddenException, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, CurrentStaff } from '../access/staff-auth.guard.js';
import { uploadResultSchema } from '../catalog/catalog-admin.schemas.js';
import { ApiErrors, ApiOk, ApiPathParam } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MAX_PHOTO_BYTES, UploadsService, type UploadFolder } from './uploads.service.js';

/** The parts of an uploaded file we use (multer keeps it in memory). */
interface UploadedPhoto { buffer: Buffer; size: number }

/** Who may upload into which folder. Profile photos have their own addresses: POST /me/photo and POST /admin/auth/me/photo. */
const needs: Record<Exclude<UploadFolder, 'avatars'>, 'products.edit' | 'categories.edit' | 'tickets.reply'> = { products: 'products.edit', categories: 'categories.edit', tickets: 'tickets.reply' };

@ApiTags('Admin: catalogue')
@AdminRoute()
@Controller('admin/uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post(':folder')
  // In memory, at most one file of 2 MB: anything bigger is stopped while it arrives (413).
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0 } }))
  @ApiOperation({
    summary: 'Upload a photo',
    description: 'Form data with one file in the field "photo": JPG, PNG or WebP, up to 2 MB. Answers with the address to save in a product or category. '
      + 'products needs products.edit, categories needs categories.edit, tickets (photos in replies to shoppers) needs tickets.reply.',
  })
  @ApiPathParam('folder', 'products, categories or tickets', 'products')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['photo'], properties: { photo: { type: 'string', format: 'binary' } } } })
  @ApiOk(uploadResultSchema, 'Saved', 201)
  @ApiErrors([400, 'NOT_A_PHOTO; NO_FILE; INVALID_INPUT'], [413, 'TOO_LARGE: over 2 MB'])
  async upload(
    @Param('folder', new ZodPipe(z.enum(['products', 'categories', 'tickets']))) folder: keyof typeof needs,
    @UploadedFile() file: UploadedPhoto | undefined,
    @CurrentStaff() viewer: StaffPrincipal,
  ) {
    if (!viewer.permissions.has(needs[folder])) throw new ForbiddenException({ code: 'NOT_ALLOWED', message: 'Your role does not allow this.', missing: [needs[folder]] });
    if (!file) throw new BadRequestException({ code: 'NO_FILE', field: 'photo', message: 'Choose a photo.' });
    return this.uploads.savePhoto(folder, file.buffer);
  }
}
