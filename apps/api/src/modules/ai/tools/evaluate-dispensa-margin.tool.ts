import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { DispensaMarginResult } from '@opsmind/shared-types';
import { ROLE_HIERARCHY } from '../../../shared/constants/roles.constant';
import { FINANCE_READ_ROLE } from '../../finance/finance.constants';
import { DispensaRadarService } from '../../opsgov/dispensa-radar.service';
import type { AiTool, AiToolContext } from './ai-tool.interface';

interface Input {
  quantity: number;
  bidUnitPriceCents: number;
  supplierUnitCostCents: number;
  freightCents?: number;
  supplierPaymentTermDays: number;
}

const isNonNegativeInt = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

// Conta pura com a política da organização (margem mínima, caixa, cartão, faixa). Dado financeiro: MANAGER+.
@Injectable()
export class EvaluateDispensaMarginTool implements AiTool<Input> {
  readonly name = 'evaluate_dispensa_margin';
  readonly description =
    'Calcula se vale disputar um item de dispensa: receita, custo total, lucro, margem, menor lance que mantém a ' +
    'margem mínima da empresa e os motivos de recusa (margem baixa, fornecedor sem prazo, custo acima de caixa + ' +
    'cartão, valor fora da faixa). Valores em centavos (BRL). Não grava nada. Só para gerentes e acima.';
  readonly inputSchema = {
    type: 'object',
    properties: {
      quantity: { type: 'integer', minimum: 1, description: 'Quantidade do item.' },
      bidUnitPriceCents: { type: 'integer', minimum: 0, description: 'Lance por unidade, em centavos.' },
      supplierUnitCostCents: { type: 'integer', minimum: 0, description: 'Custo do fornecedor por unidade, em centavos.' },
      freightCents: { type: 'integer', minimum: 0, description: 'Frete total, em centavos. Padrão 0.' },
      supplierPaymentTermDays: { type: 'integer', minimum: 0, description: 'Dias que o fornecedor dá para pagar (0 = à vista).' },
    },
    required: ['quantity', 'bidUnitPriceCents', 'supplierUnitCostCents', 'supplierPaymentTermDays'],
    additionalProperties: false,
  };

  constructor(private readonly radar: DispensaRadarService) {}

  async execute(input: Input, context: AiToolContext): Promise<DispensaMarginResult> {
    const level = ROLE_HIERARCHY.indexOf(context.role as never);
    if (level < 0 || level > ROLE_HIERARCHY.indexOf(FINANCE_READ_ROLE as never)) {
      throw new ForbiddenException('Seu papel nesta organização não permite ver custos e margens — peça a um gerente.');
    }
    const ints = [input.bidUnitPriceCents, input.supplierUnitCostCents, input.freightCents ?? 0, input.supplierPaymentTermDays];
    if (!Number.isInteger(input.quantity) || input.quantity < 1 || !ints.every(isNonNegativeInt)) {
      throw new BadRequestException('Use inteiros: quantidade a partir de 1 e valores em centavos não negativos');
    }
    return this.radar.evaluate(context.organizationId, {
      quantity: input.quantity,
      bidUnitPriceCents: input.bidUnitPriceCents,
      supplierUnitCostCents: input.supplierUnitCostCents,
      freightCents: input.freightCents ?? 0,
      supplierPaymentTermDays: input.supplierPaymentTermDays,
    });
  }
}
