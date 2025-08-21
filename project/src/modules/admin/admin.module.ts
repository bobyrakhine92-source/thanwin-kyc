import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { KycModule } from '../kyc/kyc.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [KycModule, ComplianceModule, AuditModule],
  controllers: [AdminController],
})
export class AdminModule {}