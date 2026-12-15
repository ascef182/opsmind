import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { AiTool, AiToolContext } from './ai-tool.interface';

interface Input {
  status?: 'RADAR' | 'ANALISE' | 'PROPOSTA' | 'DISPUTA';
  closingWithinDays?: number;
  limit?: number;
}

export interface DispensaSummary {
  id: string;
  agency: string;
  object: string;
  status: string;
  proposalClosesAt: string | null;
  estimatedValueCents: number | null;
  editalUrl: string | null;
  items: Array<{
    id: string;
    number: number;
    description: string;
    quantity: number;
    estimatedUnitCents: number | null;
    isMaterial: boolean | null;
    meEppOnly: boolean;
  }>;
}

const OPEN = ['RADAR', 'ANALISE', 'PROPOSTA', 'DISPUTA'] as const;
const DAY_MS = 86_400_000;

// Só leitura. Descartar, avançar ou enviar proposta segue sendo ação humana na tela.
@Injectable()
export class ListDispensasTool implements AiTool<Input> {
  readonly name = 'list_dispensas';
  readonly description =
    'Lista as dispensas eletrônicas abertas que o radar trouxe do PNCP (e as cadastradas à mão), das que fecham ' +
    'primeiro para as últimas: órgão, objeto, prazo da proposta com hora, valor estimado, link do edital e os itens ' +
    'com quantidade e valor unitário estimado. Valores em centavos (BRL). Não altera nada.';
  readonly inputSchema = {
    type: 'object',
    properties: {
      status: { type: 'string', enum: [...OPEN], description: 'Filtrar por etapa. Omitir para todas as abertas.' },
      closingWithinDays: { type: 'integer', minimum: 1, maximum: 60, description: 'Só as que fecham nos próximos N dias.' },
      limit: { type: 'integer', minimum: 1, maximum: 30, description: 'Máximo de dispensas (padrão 10).' },
    },
    required: [],
    additionalProperties: false,
  };

  constructor(private readonly prisma: PrismaService) {}

  async execute(input: Input, context: AiToolContext, now = new Date()): Promise<DispensaSummary[]> {
    if (input.status !== undefined && !(OPEN as readonly string[]).includes(input.status)) {
      throw new BadRequestException('status inválido');
    }
    const days = input.closingWithinDays;
    const rows = await this.prisma.procurementOpportunity.findMany({
      where: {
        organizationId: context.organizationId,
        modality: 'DISPENSA',
        status: input.status ?? { in: [...OPEN] },
        proposalClosesAt: { gt: now, ...(days ? { lte: new Date(now.getTime() + days * DAY_MS) } : {}) },
      },
      orderBy: { proposalClosesAt: 'asc' },
      take: Math.min(input.limit ?? 10, 30),
      include: { items: { orderBy: { number: 'asc' } } },
    });
    return rows.map((o) => ({
      id: o.id,
      agency: o.agency,
      object: o.object,
      status: o.status,
      proposalClosesAt: o.proposalClosesAt?.toISOString() ?? null,
      estimatedValueCents: o.estimatedValueCents,
      editalUrl: o.editalUrl,
      items: o.items.map((i) => ({
        id: i.id,
        number: i.number,
        description: i.description,
        quantity: i.quantity.toNumber(),
        estimatedUnitCents: i.estimatedUnitCents,
        isMaterial: i.isMaterial,
        meEppOnly: i.meEppOnly,
      })),
    }));
  }
}
