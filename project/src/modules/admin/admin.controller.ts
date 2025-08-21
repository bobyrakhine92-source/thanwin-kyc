import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles, UserRole } from '../../common/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { User } from '../user/entities/user.entity';
import { KycService } from '../kyc/kyc.service';
import { ComplianceService } from '../compliance/compliance.service';
import { AuditService } from '../audit/audit.service';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER, UserRole.REVIEWER)
@ApiBearerAuth()
export class AdminController {
  constructor(
    private kycService: KycService,
    private complianceService: ComplianceService,
    private auditService: AuditService,
  ) {}

  @Get('applications')
  @ApiOperation({ summary: 'Get all KYC applications for review' })
  getApplicationsForReview() {
    return this.kycService.getApplicationsForReview();
  }

  @Post('applications/:id/approve')
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER)
  @ApiOperation({ summary: 'Approve KYC application' })
  approveApplication(@Param('id') id: string, @GetUser() user: User) {
    return this.kycService.approveApplication(id, user.id);
  }

  @Post('applications/:id/reject')
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER)
  @ApiOperation({ summary: 'Reject KYC application' })
  rejectApplication(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @GetUser() user: User,
  ) {
    return this.kycService.rejectApplication(id, reason, user.id);
  }

  @Put('applications/:id/status')
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER)
  @ApiOperation({ summary: 'Update KYC application status' })
  updateApplicationStatus(
    @Param('id') id: string,
    @Body('status') status: string,
    @Body('notes') notes?: string,
    @GetUser() user: User,
  ) {
    return this.kycService.updateStatus(id, status as any, user.id, notes);
  }

  @Post('compliance/check/:kycApplicationId')
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER)
  @ApiOperation({ summary: 'Run compliance checks' })
  runComplianceChecks(@Param('kycApplicationId') kycApplicationId: string) {
    return this.complianceService.performComplianceChecks(kycApplicationId);
  }

  @Get('compliance/checks/:kycApplicationId')
  @ApiOperation({ summary: 'Get compliance check results' })
  getComplianceChecks(@Param('kycApplicationId') kycApplicationId: string) {
    return this.complianceService.getComplianceChecks(kycApplicationId);
  }

  @Get('audit-logs')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Get audit logs' })
  getAuditLogs(
    @Query('limit') limit: number = 50,
    @Query('offset') offset: number = 0,
  ) {
    return this.auditService.getAllAuditLogs(limit, offset);
  }
}