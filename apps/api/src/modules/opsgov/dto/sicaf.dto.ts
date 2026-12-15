import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { SICAF_LEVEL_STATUSES, type SicafLevelStatus } from '@opsmind/shared-types';

const DIGITS_11 = /^[0-9]{11}$/;

// null limpa o campo; ausente mantém. CPF e CEP chegam só com dígitos.
export class UpdateSicafProfileDto {
  @IsOptional()
  @IsIn(['MATERIAL', 'SERVICO', 'AMBOS'])
  supplyKind?: 'MATERIAL' | 'SERVICO' | 'AMBOS';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  supplyLines?: string[];

  @IsOptional() @Matches(/^[0-9]{8}$/) cep?: string | null;
  @IsOptional() @IsString() @MaxLength(160) contactName?: string | null;
  @IsOptional() @IsEmail() @MaxLength(160) contactEmail?: string | null;
  @IsOptional() @Matches(/^[0-9]{10,11}$/) contactPhone?: string | null;
  @IsOptional() @IsString() @MaxLength(160) legalRepName?: string | null;
  @IsOptional() @Matches(DIGITS_11) legalRepCpf?: string | null;
  @IsOptional() @IsString() @MaxLength(160) registrantName?: string | null;
  @IsOptional() @Matches(DIGITS_11) registrantCpf?: string | null;
  @IsOptional() @IsEmail() @MaxLength(160) registrantEmail?: string | null;
  @IsOptional() @IsString() @MaxLength(80) bankName?: string | null;
  @IsOptional() @Matches(/^[0-9]{1,6}(-[0-9Xx])?$/) bankAgency?: string | null;
  @IsOptional() @Matches(/^[0-9]{1,15}(-[0-9Xx])?$/) bankAccount?: string | null;
}

export class UpdateSicafLevelDto {
  @IsIn(SICAF_LEVEL_STATUSES)
  status!: SicafLevelStatus;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validUntil?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
