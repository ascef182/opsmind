import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_AMOUNT_CENTS } from '../../finance/finance.constants';

export class UpdateDispensaRadarSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(27)
  @Matches(/^[A-Z]{2}$/, { each: true })
  ufs?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MinLength(2, { each: true })
  @MaxLength(60, { each: true })
  keywords?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  minValueCents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  maxValueCents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9_999)
  minMarginBps?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  cashCents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  creditCents?: number;
}

export class DispensaQuoteDto {
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  bidUnitPriceCents!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  supplierUnitCostCents!: number;

  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  freightCents!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  otherCostsCents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_000)
  cardFeeBps?: number;

  @IsInt()
  @Min(0)
  @Max(365)
  supplierPaymentTermDays!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  expectedGovernmentPaymentDays?: number;
}

