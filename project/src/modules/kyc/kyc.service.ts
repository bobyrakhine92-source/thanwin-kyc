import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KycApplication } from './entities/kyc-application.entity';
import { KycDocument } from './entities/kyc-document.entity';
import { CreateKycApplicationDto } from './dto/create-kyc-application.dto';
import { KycStatus } from './enums/kyc-status.enum';
import { RiskLevel } from './enums/risk-level.enum';
import { AuditService } from '../audit/audit.service';
import { ComplianceService } from '../compliance/compliance.service';

@Injectable()
export class KycService {
  constructor(
    @InjectRepository(KycApplication)
    private kycRepository: Repository<KycApplication>,
    @InjectRepository(KycDocument)
    private documentRepository: Repository<KycDocument>,
    private auditService: AuditService,
    private complianceService: ComplianceService,
  ) {}

  async createApplication(
    userId: string,
    createKycApplicationDto: CreateKycApplicationDto,
  ): Promise<KycApplication> {
    // Check for existing pending application
    const existingApplication = await this.kycRepository.findOne({
      where: {
        userId,
        status: KycStatus.PENDING,
      },
    });

    if (existingApplication) {
      throw new BadRequestException('User already has a pending KYC application');
    }

    const application = this.kycRepository.create({
      userId,
      status: KycStatus.PENDING,
      riskLevel: RiskLevel.LOW,
      riskScore: 0,
    });

    const savedApplication = await this.kycRepository.save(application);

    await this.auditService.log(
      userId,
      'KYC_APPLICATION_CREATED',
      `KYC application created with ID: ${savedApplication.id}`,
    );

    return savedApplication;
  }

  async getUserApplication(userId: string): Promise<KycApplication | null> {
    return this.kycRepository.findOne({
      where: { userId },
      relations: ['documents'],
      order: { createdAt: 'DESC' },
    });
  }

  async getApplicationById(id: string): Promise<KycApplication> {
    const application = await this.kycRepository.findOne({
      where: { id },
      relations: ['documents', 'user'],
    });

    if (!application) {
      throw new NotFoundException('KYC application not found');
    }

    return application;
  }

  async updateStatus(
    applicationId: string,
    status: KycStatus,
    reviewerId?: string,
    notes?: string,
  ): Promise<KycApplication> {
    const application = await this.getApplicationById(applicationId);

    application.status = status;
    if (reviewerId) {
      application.reviewedBy = reviewerId;
      application.reviewedAt = new Date();
    }
    if (notes) {
      application.reviewerNotes = notes;
    }

    const updatedApplication = await this.kycRepository.save(application);

    await this.auditService.log(
      application.userId,
      'KYC_STATUS_UPDATED',
      `KYC status updated to ${status}`,
      { applicationId, reviewerId, notes },
    );

    return updatedApplication;
  }

  async updateRiskScore(
    applicationId: string,
    riskScore: number,
  ): Promise<KycApplication> {
    const application = await this.getApplicationById(applicationId);

    application.riskScore = riskScore;
    
    // Update risk level based on score
    if (riskScore >= 80) {
      application.riskLevel = RiskLevel.VERY_HIGH;
    } else if (riskScore >= 60) {
      application.riskLevel = RiskLevel.HIGH;
    } else if (riskScore >= 30) {
      application.riskLevel = RiskLevel.MEDIUM;
    } else {
      application.riskLevel = RiskLevel.LOW;
    }

    // Flag for manual review if high risk
    if (application.riskLevel === RiskLevel.HIGH || application.riskLevel === RiskLevel.VERY_HIGH) {
      application.requiresManualReview = true;
    }

    return this.kycRepository.save(application);
  }

  async rejectApplication(
    applicationId: string,
    reason: string,
    reviewerId: string,
  ): Promise<KycApplication> {
    const application = await this.getApplicationById(applicationId);

    application.status = KycStatus.REJECTED;
    application.rejectionReason = reason;
    application.reviewedBy = reviewerId;
    application.reviewedAt = new Date();

    const updatedApplication = await this.kycRepository.save(application);

    await this.auditService.log(
      application.userId,
      'KYC_APPLICATION_REJECTED',
      `KYC application rejected: ${reason}`,
      { applicationId, reviewerId },
    );

    return updatedApplication;
  }

  async approveApplication(
    applicationId: string,
    reviewerId: string,
  ): Promise<KycApplication> {
    const application = await this.getApplicationById(applicationId);

    application.status = KycStatus.VERIFIED;
    application.reviewedBy = reviewerId;
    application.reviewedAt = new Date();

    const updatedApplication = await this.kycRepository.save(application);

    await this.auditService.log(
      application.userId,
      'KYC_APPLICATION_APPROVED',
      'KYC application approved',
      { applicationId, reviewerId },
    );

    return updatedApplication;
  }

  async getApplicationsForReview(): Promise<KycApplication[]> {
    return this.kycRepository.find({
      where: [
        { status: KycStatus.MANUAL_REVIEW },
        { requiresManualReview: true },
      ],
      relations: ['user', 'documents'],
      order: { createdAt: 'ASC' },
    });
  }
}