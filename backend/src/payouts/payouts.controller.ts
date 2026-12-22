import { applyDecorators, Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { adjustInputSchema, holdInputSchema, payInputSchema, payoutListSchema, payoutSchema, type AdjustInput, type PayInput } from './payouts.schemas.js';
import { PayoutsService } from './payouts.service.js';

const id = () => ApiPathParam('id', 'Payout number without "PO-"', 1001);
/** Summary, path parameter and answer of every action: each one answers the payout after the change. */
const changed = (summary: string, description: string) => applyDecorators(ApiOperation({ summary, description }), id(), ApiOk(payoutSchema, 'The payout after the change'));

@ApiTags('Admin: payouts')
@AdminRoute()
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Get()
  @Can('payouts.view')
  @ApiOperation({ summary: 'Every payout', description: 'One per business per week, newest week first. Store staff see their own business only. Numbers in paise, counted live until paid.' })
  @ApiOk(payoutListSchema)
  async list(@CurrentStaff() viewer: StaffPrincipal) {
    return { payouts: await this.payouts.list(viewer) };
  }

  @Get(':id')
  @Can('payouts.view')
  @ApiOperation({ summary: 'One payout', description: 'With the orders and refunds it counts, and its history.' })
  @id()
  @ApiOk(payoutSchema)
  @ApiErrors([404, 'NO_PAYOUT'])
  get(@IdParam() payoutId: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.payouts.get(payoutId, viewer);
  }

  @Post(':id/pay')
  @HttpCode(200)
  @Can('payouts.pay')
  @changed('Mark as paid', 'Send the money from the bank first. Freezes the numbers: a paid payout never changes. Needs the owner’s bank details.')
  @ApiBodyFrom(payInputSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PAYOUT'], [409, 'PAYOUT_NOT_DUE, PAYOUT_PAID, NO_BANK or REFERENCE_USED'])
  pay(@IdParam() payoutId: number, @Body(new ZodPipe(payInputSchema)) body: PayInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.payouts.pay(payoutId, body, viewer);
  }

  @Post(':id/hold')
  @HttpCode(200)
  @Can('payouts.pay')
  @changed('Put on hold', 'Only a payout that is due. The owner sees the reason. Nothing is paid until it is released.')
  @ApiBodyFrom(holdInputSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PAYOUT'], [409, 'PAYOUT_NOT_DUE or PAYOUT_PAID'])
  hold(@IdParam() payoutId: number, @Body(new ZodPipe(holdInputSchema)) body: { reason: string }, @CurrentStaff() viewer: StaffPrincipal) {
    return this.payouts.hold(payoutId, body.reason, viewer);
  }

  @Post(':id/release')
  @HttpCode(200)
  @Can('payouts.pay')
  @changed('Release', 'Takes a payout off hold, back to the ones to pay.')
  @ApiErrors([404, 'NO_PAYOUT'], [409, 'NOT_HELD'])
  release(@IdParam() payoutId: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.payouts.release(payoutId, viewer);
  }

  @Post(':id/adjustments')
  @HttpCode(200)
  @Can('payouts.pay')
  @changed('Add an adjustment', 'Money added (above zero) or taken off (below zero) by hand, with a reason the owner sees. Not on a paid payout.')
  @ApiBodyFrom(adjustInputSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PAYOUT'], [409, 'PAYOUT_PAID'])
  adjust(@IdParam() payoutId: number, @Body(new ZodPipe(adjustInputSchema)) body: AdjustInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.payouts.adjust(payoutId, body, viewer);
  }

  @Delete(':id/adjustments/:adjustmentId')
  @Can('payouts.pay')
  @changed('Remove an adjustment', 'Only while the payout isn’t paid. It shows in the history.')
  @ApiPathParam('adjustmentId', 'Adjustment id', 1)
  @ApiErrors([404, 'NO_PAYOUT or NO_ADJUSTMENT'], [409, 'PAYOUT_PAID'])
  removeAdjustment(@IdParam() payoutId: number, @IdParam('adjustmentId') adjustmentId: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.payouts.removeAdjustment(payoutId, adjustmentId, viewer);
  }
}
