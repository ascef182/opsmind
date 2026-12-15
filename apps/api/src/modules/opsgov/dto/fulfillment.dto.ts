import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { FULFILLMENT_STAGES, type FulfillmentStage } from '@opsmind/shared-types';
import { MAX_AMOUNT_CENTS } from '../../finance/finance.constants';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class RecordFulfillmentDto {
  @IsIn(FULFILLMENT_STAGES)
  stage!: FulfillmentStage;

  @Matches(DATE)
  occurredOn!: string;

  @IsOptional() @Matches(DATE) dueDate?: string | null;
  @IsOptional() @IsString() @MaxLength(80) documentNumber?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_AMOUNT_CENTS) amountCents?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}
