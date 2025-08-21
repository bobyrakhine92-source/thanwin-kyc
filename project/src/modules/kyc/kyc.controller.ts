import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { KycService } from './kyc.service';
import { CreateKycApplicationDto } from './dto/create-kyc-application.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles, UserRole } from '../../common/decorators/roles.decorator';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { User } from '../user/entities/user.entity';

@ApiTags('KYC')
@Controller('kyc')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Post('application')
  @ApiOperation({ summary: 'Create KYC application' })
  createApplication(
    @GetUser() user: User,
    @Body() createKycApplicationDto: CreateKycApplicationDto,
  ) {
    return this.kycService.createApplication(user.id, createKycApplicationDto);
  }

  @Get('application')
  @ApiOperation({ summary: 'Get current user KYC application' })
  getUserApplication(@GetUser() user: User) {
    return this.kycService.getUserApplication(user.id);
  }

  @Get('application/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER, UserRole.REVIEWER)
  @ApiOperation({ summary: 'Get KYC application by ID (Admin/Reviewer only)' })
  async getApplication(@GetUser() user: User, @Param('id') id: string) {
    const application = await this.kycService.getApplicationById(id);
    
    // Users can only view their own applications
    if (
      !user.roles.includes(UserRole.ADMIN) &&
      !user.roles.includes(UserRole.COMPLIANCE_OFFICER) &&
      !user.roles.includes(UserRole.REVIEWER) &&
      application.userId !== user.id
    ) {
      throw new ForbiddenException('Access denied');
    }

    return application;
  }

  @Get('applications/review')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER, UserRole.REVIEWER)
  @ApiOperation({ summary: 'Get applications for manual review' })
  getApplicationsForReview() {
    return this.kycService.getApplicationsForReview();
  }
}