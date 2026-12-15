import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DELIVERY_MODES, type DeliveryMode } from '@opsmind/shared-types';
import { MAX_AMOUNT_CENTS } from '../../finance/finance.constants';

// null limpa o campo; ausente mantém.
export class UpdateDeliveryPlanDto {
  @IsOptional() @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(365) deadlineDays?: number | null;
  @IsOptional() @IsIn(DELIVERY_MODES) mode?: DeliveryMode | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_AMOUNT_CENTS) costCents?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}
