import { Module } from '@nestjs/common';
import { RolesGuard } from '../../shared/guards/roles.guard';
import { TenantGuard } from '../../shared/guards/tenant.guard';
import { CustomersModule } from '../customers/customers.module';
import { FinanceModule } from '../finance/finance.module';
import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';
import { CompanyProfileController } from './company-profile.controller';
import { CompanyProfileService } from './company-profile.service';
import { ComplianceController } from './compliance.controller';
import { ComplianceService } from './compliance.service';
import { DispensaRadarController } from './dispensa-radar.controller';
import { DispensaRadarService } from './dispensa-radar.service';
import { PNCP_GATEWAY, PncpGatewayService } from '@opsmind/integrations';
import { SupplierInquiriesService } from './supplier-inquiries.service';
import { DispensaPlanController } from './dispensa-plan.controller';
import { DispensaPlanService } from './dispensa-plan.service';
import { FulfillmentController } from './fulfillment.controller';
import { FulfillmentService } from './fulfillment.service';
import { SicafController } from './sicaf.controller';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';
import { SicafService } from './sicaf.service';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';
import { RevenueController } from './revenue.controller';
import { RevenueService } from './revenue.service';
import { SimplesController } from './simples.controller';
import { SimplesService } from './simples.service';
import { TechnicalCertificatesService } from './technical-certificates.service';

@Module({
  imports: [FinanceModule, CustomersModule],
  controllers: [CompanyProfileController, RevenueController, SimplesController, ComplianceController, AccountingController, ProcurementController, DispensaRadarController, SicafController, SuppliersController, FulfillmentController, DispensaPlanController],
  providers: [
    CompanyProfileService,
    RevenueService,
    SimplesService,
    ComplianceService,
    AccountingService,
    TechnicalCertificatesService,
    ProcurementService,
    DispensaRadarService,
    SicafService,
    SuppliersService,
    FulfillmentService,
    SupplierInquiriesService,
    DispensaPlanService,
    { provide: PNCP_GATEWAY, useFactory: () => new PncpGatewayService() },
    TenantGuard,
    RolesGuard,
  ],
  exports: [
    CompanyProfileService,
    RevenueService,
    SimplesService,
    ComplianceService,
    AccountingService,
    TechnicalCertificatesService,
    ProcurementService,
    DispensaRadarService,
  ],
})
export class OpsGovModule {}
