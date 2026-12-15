import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { SUPPLIER_INQUIRY_STATUSES, type SupplierInquiryStatus } from '@opsmind/shared-types';
import { MAX_AMOUNT_CENTS } from '../../finance/finance.constants';

export class CreateSupplierDto {
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsOptional() @Matches(/^[0-9]{14}$/) cnpj?: string | null;
  @IsOptional() @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @Matches(/^[0-9]{10,13}$/) phone?: string | null;
  @IsOptional() @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(500) website?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(365) paymentTermDays?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class UpdateSupplierDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) name?: string;
  @IsOptional() @Matches(/^[0-9]{14}$/) cnpj?: string | null;
  @IsOptional() @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @Matches(/^[0-9]{10,13}$/) phone?: string | null;
  @IsOptional() @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(500) website?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(365) paymentTermDays?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class CreateSupplierQuoteDto {
  @IsString() supplierId!: string;
  @IsInt() @Min(0) @Max(MAX_AMOUNT_CENTS) unitCostCents!: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_AMOUNT_CENTS) freightCents?: number;
  @IsInt() @Min(0) @Max(365) paymentTermDays!: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) validUntil?: string | null;
  @IsOptional() @IsUrl({ protocols: ['https', 'http'], require_protocol: true }) @MaxLength(500) url?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}

export class UpsertSupplierInquiryDto {
  @IsIn(SUPPLIER_INQUIRY_STATUSES) status!: SupplierInquiryStatus;
  @IsOptional() @IsBoolean() hasProduct?: boolean | null;
  @IsOptional() @IsBoolean() canDeliver?: boolean | null;
  @IsOptional() @IsInt() @Min(0) @Max(365) paymentTermDays?: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string | null;
}
