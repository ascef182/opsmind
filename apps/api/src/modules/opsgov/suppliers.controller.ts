import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { WRITE_ROLES } from '../../shared/constants/roles.constant';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { TransactionTimeout } from '../../shared/decorators/transaction-timeout.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import { RolesGuard } from '../../shared/guards/roles.guard';
import { TenantGuard } from '../../shared/guards/tenant.guard';
import { FINANCE_READ_ROLE } from '../finance/finance.constants';
import { CreateSupplierDto, CreateSupplierQuoteDto, UpdateSupplierDto, UpsertSupplierInquiryDto } from './dto/supplier.dto';
import { SupplierDiscoveryService, type SupplierSearchResult } from './supplier-discovery.service';
import { SupplierInquiriesService, type SupplierInquiryView } from './supplier-inquiries.service';
import { SuppliersService, type SupplierQuoteView, type SupplierView } from './suppliers.service';

// Cadastro de fornecedor é operacional (WRITE_ROLES). Cotação tem custo e margem:
// leitura e escrita MANAGER+, como o resto do dado financeiro do OpsGov.
@UseGuards(TenantGuard, RolesGuard)
@Controller('organizations/:organizationId/opsgov')
export class SuppliersController {
  constructor(
    private readonly suppliers: SuppliersService,
    private readonly inquiries: SupplierInquiriesService,
    private readonly discovery: SupplierDiscoveryService,
  ) {}

  @Get('suppliers')
  list(@Param('organizationId') organizationId: string): Promise<SupplierView[]> {
    return this.suppliers.list(organizationId);
  }

  @Roles(...WRITE_ROLES)
  @Post('suppliers')
  create(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateSupplierDto,
  ): Promise<SupplierView> {
    return this.suppliers.create(organizationId, dto, { type: 'USER', id: user.id });
  }

  @Roles(...WRITE_ROLES)
  @Patch('suppliers/:supplierId')
  update(
    @Param('organizationId') organizationId: string,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateSupplierDto,
  ): Promise<SupplierView> {
    return this.suppliers.update(organizationId, supplierId, dto, { type: 'USER', id: user.id });
  }

  @Roles(FINANCE_READ_ROLE)
  @Get('procurement/:opportunityId/items/:itemId/quotes')
  listQuotes(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<SupplierQuoteView[]> {
    return this.suppliers.listQuotes(organizationId, opportunityId, itemId);
  }

  @Roles(FINANCE_READ_ROLE)
  @Post('procurement/:opportunityId/items/:itemId/quotes')
  createQuote(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateSupplierQuoteDto,
  ): Promise<SupplierQuoteView> {
    return this.suppliers.createQuote(organizationId, opportunityId, itemId, dto, { type: 'USER', id: user.id });
  }

  @Roles(FINANCE_READ_ROLE)
  @Delete('procurement/:opportunityId/items/:itemId/quotes/:quoteId')
  @HttpCode(204)
  removeQuote(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('quoteId', ParseUUIDPipe) quoteId: string,
    @CurrentUser() user: { id: string },
  ): Promise<void> {
    return this.suppliers.removeQuote(organizationId, opportunityId, itemId, quoteId, { type: 'USER', id: user.id });
  }

  // Contato com fornecedor não tem preço nem margem: leitura para todos, escrita WRITE_ROLES.
  @Get('procurement/:opportunityId/items/:itemId/inquiries')
  listInquiries(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<SupplierInquiryView[]> {
    return this.inquiries.list(organizationId, opportunityId, itemId);
  }

  @Roles(...WRITE_ROLES)
  @Put('procurement/:opportunityId/items/:itemId/inquiries/:supplierId')
  upsertInquiry(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpsertSupplierInquiryDto,
  ): Promise<SupplierInquiryView> {
    return this.inquiries.upsert(organizationId, opportunityId, itemId, supplierId, dto, { type: 'USER', id: user.id });
  }

  @Get('procurement/:opportunityId/items/:itemId/inquiries/:supplierId/message')
  inquiryMessage(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('supplierId', ParseUUIDPipe) supplierId: string,
  ): Promise<{ text: string }> {
    return this.inquiries.message(organizationId, opportunityId, itemId, supplierId);
  }

  // Pesquisa na web: demora (até ~1 min) e só sugere candidatos, nada é cadastrado.
  @Roles(...WRITE_ROLES)
  @TransactionTimeout(120_000)
  @Post('procurement/:opportunityId/items/:itemId/supplier-search')
  searchSuppliers(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<SupplierSearchResult> {
    return this.discovery.search(organizationId, opportunityId, itemId);
  }
}
