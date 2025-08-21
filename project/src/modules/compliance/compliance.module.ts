import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComplianceService } from './compliance.service';
import { ComplianceController } from './compliance.controller';
import { WatchlistEntry } from './entities/watchlist-entry.entity';
import { ComplianceCheck } from './entities/compliance-check.entity';
import { KycApplication } from '../kyc/entities/kyc-application.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WatchlistEntry, ComplianceCheck, KycApplication]),
    AuditModule,
  ],
  controllers: [ComplianceController],
  providers: [ComplianceService],
  exports: [ComplianceService],
})
export class ComplianceModule {}