import { Controller, Get, Post, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ComplianceService } from './compliance.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles, UserRole } from '../../common/decorators/roles.decorator';

@ApiTags('Compliance')
@Controller('compliance')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  @Post('check/:kycApplicationId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER)
  @ApiOperation({ summary: 'Perform compliance checks' })
  performComplianceChecks(@Param('kycApplicationId') kycApplicationId: string) {
    return this.complianceService.performComplianceChecks(kycApplicationId);
  }

  @Get('checks/:kycApplicationId')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER, UserRole.REVIEWER)
  @ApiOperation({ summary: 'Get compliance check results' })
  getComplianceChecks(@Param('kycApplicationId') kycApplicationId: string) {
    return this.complianceService.getComplianceChecks(kycApplicationId);
  }

  @Post('watchlist/load')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Load watchlist data (Admin only)' })
  loadWatchlistData() {
    return this.complianceService.loadWatchlistData();
  }
}