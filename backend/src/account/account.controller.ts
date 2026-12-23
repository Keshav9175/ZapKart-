import { BadRequestException, Body, Controller, Delete, HttpCode, Patch, Post, Put, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { codeSentSchema, publicCustomerSchema } from '../auth/auth.schemas.js';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MAX_AVATAR_BYTES } from '../uploads/uploads.service.js';
import { contactCodeSchema, contactSchema, profileInputSchema, type ContactCodeInput, type ContactInput, type ProfileInput } from './account.schemas.js';
import { AccountService } from './account.service.js';

/** The logged-in shopper's own details. Reading them is GET /auth/me. */
@ApiTags('Shopper: profile')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Patch('profile')
  @ApiOperation({ summary: 'Change my name or offer messages', description: 'Send only what changes.' })
  @ApiBodyFrom(profileInputSchema)
  @ApiOk(publicCustomerSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [401, 'NO_TOKEN; NO_SESSION'])
  update(@CustomerId() customerId: number, @Body(new ZodPipe(profileInputSchema)) body: ProfileInput) {
    return this.account.update(customerId, body);
  }

  @Post('photo')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 0 } }))
  @ApiOperation({ summary: 'Upload my profile photo', description: 'Form data with one file in the field "photo": JPG, PNG or WebP, up to 100 KB. The website makes it 256 x 256 first. Replaces the old photo.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['photo'], properties: { photo: { type: 'string', format: 'binary' } } } })
  @ApiOk(publicCustomerSchema)
  @ApiErrors([400, 'NOT_A_PHOTO; NO_FILE'], [401, 'NO_TOKEN; NO_SESSION'], [413, 'TOO_LARGE: over 100 KB'])
  setPhoto(@CustomerId() customerId: number, @UploadedFile() file: { buffer: Buffer } | undefined) {
    if (!file) throw new BadRequestException({ code: 'NO_FILE', field: 'photo', message: 'Choose a photo.' });
    return this.account.setPhoto(customerId, file.buffer);
  }

  @Delete('photo')
  @ApiOperation({ summary: 'Take off my profile photo' })
  @ApiOk(publicCustomerSchema)
  @ApiErrors([401, 'NO_TOKEN; NO_SESSION'])
  removePhoto(@CustomerId() customerId: number) {
    return this.account.setPhoto(customerId, null);
  }

  @Post('profile/contact/code')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Change my number or email, step 1: send a code',
    description: 'New email: the code goes to the NEW email, which proves it is theirs. New number: we have no SMS, so the code goes to the account’s email.',
  })
  @ApiBodyFrom(contactSchema)
  @ApiOk(codeSentSchema, 'Code sent')
  @ApiErrors([400, 'INVALID_INPUT; SAME: it is their number or email already'], [401, 'NO_TOKEN; NO_SESSION'], [409, 'PHONE_TAKEN; EMAIL_TAKEN'], [429, 'TOO_SOON; TOO_MANY_REQUESTS'], [503, 'CANNOT_SEND'])
  sendCode(@CustomerId() customerId: number, @Body(new ZodPipe(contactSchema)) body: ContactInput) {
    return this.account.sendCode(customerId, body);
  }

  @Put('profile/contact')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Change my number or email, step 2: check the code and save', description: 'After an email change, the old email gets a short note about it.' })
  @ApiBodyFrom(contactCodeSchema)
  @ApiOk(publicCustomerSchema)
  @ApiErrors([400, 'INVALID_INPUT; WRONG_CODE; CODE_EXPIRED'], [401, 'NO_TOKEN; NO_SESSION'], [409, 'PHONE_TAKEN; EMAIL_TAKEN'], [429, 'TOO_MANY_TRIES'])
  changeContact(@CustomerId() customerId: number, @Body(new ZodPipe(contactCodeSchema)) body: ContactCodeInput) {
    return this.account.changeContact(customerId, body);
  }

  @Delete('account')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete my account for good',
    description: 'Removes the name, number, email, addresses, cart, help messages and photos, and the name on reviews, and logs out everywhere. Past orders stay for the shop’s accounts, without anything about the person. Can’t be undone.',
  })
  @ApiNoContent('Deleted')
  @ApiErrors([401, 'NO_TOKEN; NO_SESSION'], [409, 'ORDER_ACTIVE: an order is on its way; REFUND_WAITING: a refund is still being checked'])
  async remove(@CustomerId() customerId: number) {
    await this.account.remove(customerId);
  }
}
