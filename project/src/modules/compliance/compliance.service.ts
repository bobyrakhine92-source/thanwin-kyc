import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { WatchlistEntry } from './entities/watchlist-entry.entity';
import { ComplianceCheck } from './entities/compliance-check.entity';
import { KycApplication } from '../kyc/entities/kyc-application.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ComplianceService {
  private readonly logger = new Logger(ComplianceService.name);

  constructor(
    @InjectRepository(WatchlistEntry)
    private watchlistRepository: Repository<WatchlistEntry>,
    @InjectRepository(ComplianceCheck)
    private complianceCheckRepository: Repository<ComplianceCheck>,
    @InjectRepository(KycApplication)
    private kycApplicationRepository: Repository<KycApplication>,
    private configService: ConfigService,
    private auditService: AuditService,
  ) {}

  async performComplianceChecks(kycApplicationId: string): Promise<ComplianceCheck[]> {
    const application = await this.kycApplicationRepository.findOne({
      where: { id: kycApplicationId },
      relations: ['user', 'documents'],
    });

    if (!application) {
      throw new Error('KYC application not found');
    }

    const checks = [];

    // Perform sanctions screening
    const sanctionsCheck = await this.performSanctionsScreening(application);
    checks.push(sanctionsCheck);

    // Perform PEP screening
    const pepCheck = await this.performPepScreening(application);
    checks.push(pepCheck);

    // Perform document validation checks
    const documentCheck = await this.performDocumentValidation(application);
    checks.push(documentCheck);

    // Calculate overall risk score
    await this.calculateRiskScore(application, checks);

    await this.auditService.log(
      application.userId,
      'COMPLIANCE_CHECKS_COMPLETED',
      `Compliance checks completed for application ${kycApplicationId}`,
      { kycApplicationId, checksPerformed: checks.length },
    );

    return checks;
  }

  private async performSanctionsScreening(
    application: KycApplication,
  ): Promise<ComplianceCheck> {
    const fullName = `${application.user.firstName} ${application.user.lastName}`;
    
    // Search watchlist for sanctions matches
    const sanctionsList = await this.watchlistRepository.find({
      where: { listType: 'SANCTIONS', isActive: true },
    });

    let bestMatch = null;
    let highestScore = 0;

    for (const entry of sanctionsList) {
      const score = this.calculateNameSimilarity(fullName, entry.name);
      
      // Also check aliases
      for (const alias of entry.aliases) {
        const aliasScore = this.calculateNameSimilarity(fullName, alias);
        if (aliasScore > score) {
          score = aliasScore;
        }
      }

      if (score > highestScore) {
        highestScore = score;
        bestMatch = entry;
      }
    }

    const status = this.determineComplianceStatus(highestScore);
    
    const complianceCheck = this.complianceCheckRepository.create({
      kycApplicationId: application.id,
      checkType: 'SANCTIONS',
      status,
      matchScore: highestScore,
      results: {
        searchName: fullName,
        totalListsSearched: sanctionsList.length,
        bestMatch: bestMatch ? {
          name: bestMatch.name,
          source: bestMatch.listSource,
          country: bestMatch.country,
        } : null,
      },
      matchedEntries: bestMatch ? [bestMatch] : [],
    });

    return this.complianceCheckRepository.save(complianceCheck);
  }

  private async performPepScreening(
    application: KycApplication,
  ): Promise<ComplianceCheck> {
    const fullName = `${application.user.firstName} ${application.user.lastName}`;
    
    // Search watchlist for PEP matches
    const pepList = await this.watchlistRepository.find({
      where: { listType: 'PEP', isActive: true },
    });

    let bestMatch = null;
    let highestScore = 0;

    for (const entry of pepList) {
      const score = this.calculateNameSimilarity(fullName, entry.name);
      
      // Also check aliases
      for (const alias of entry.aliases) {
        const aliasScore = this.calculateNameSimilarity(fullName, alias);
        if (aliasScore > score) {
          score = aliasScore;
        }
      }

      if (score > highestScore) {
        highestScore = score;
        bestMatch = entry;
      }
    }

    const status = this.determineComplianceStatus(highestScore);
    
    const complianceCheck = this.complianceCheckRepository.create({
      kycApplicationId: application.id,
      checkType: 'PEP',
      status,
      matchScore: highestScore,
      results: {
        searchName: fullName,
        totalListsSearched: pepList.length,
        bestMatch: bestMatch ? {
          name: bestMatch.name,
          source: bestMatch.listSource,
          country: bestMatch.country,
        } : null,
      },
      matchedEntries: bestMatch ? [bestMatch] : [],
    });

    return this.complianceCheckRepository.save(complianceCheck);
  }

  private async performDocumentValidation(
    application: KycApplication,
  ): Promise<ComplianceCheck> {
    const validationResults = {
      documentsProvided: application.documents.length,
      validDocuments: 0,
      expiredDocuments: 0,
      issues: [],
    };

    for (const document of application.documents) {
      if (document.ocrData) {
        const { expiryDate, issuedDate } = document.ocrData;
        
        if (expiryDate && new Date(expiryDate) < new Date()) {
          validationResults.expiredDocuments++;
          validationResults.issues.push(`${document.documentType} has expired`);
        } else {
          validationResults.validDocuments++;
        }

        // Check if proof of address documents are recent (within 3 months)
        if (document.documentType === 'utility_bill' || document.documentType === 'bank_statement') {
          if (issuedDate) {
            const threeMonthsAgo = new Date();
            threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
            if (new Date(issuedDate) < threeMonthsAgo) {
              validationResults.issues.push(`${document.documentType} is older than 3 months`);
            }
          }
        }
      }
    }

    const score = validationResults.issues.length > 0 ? 25 : 0;
    const status = validationResults.issues.length > 0 ? 'MANUAL_REVIEW' : 'CLEAR';

    const complianceCheck = this.complianceCheckRepository.create({
      kycApplicationId: application.id,
      checkType: 'DOCUMENT_VALIDATION',
      status,
      matchScore: score,
      results: validationResults,
    });

    return this.complianceCheckRepository.save(complianceCheck);
  }

  private calculateNameSimilarity(name1: string, name2: string): number {
    // Simple fuzzy string matching
    name1 = name1.toLowerCase().trim();
    name2 = name2.toLowerCase().trim();

    if (name1 === name2) return 100;

    // Split names into words
    const words1 = name1.split(/\s+/);
    const words2 = name2.split(/\s+/);

    let totalScore = 0;
    let maxScore = Math.max(words1.length, words2.length);

    for (const word1 of words1) {
      let bestWordScore = 0;
      for (const word2 of words2) {
        const score = this.levenshteinSimilarity(word1, word2);
        if (score > bestWordScore) {
          bestWordScore = score;
        }
      }
      totalScore += bestWordScore;
    }

    return Math.round((totalScore / maxScore) * 100);
  }

  private levenshteinSimilarity(str1: string, str2: string): number {
    const len1 = str1.length;
    const len2 = str2.length;

    if (len1 === 0) return len2 === 0 ? 100 : 0;
    if (len2 === 0) return 0;

    const matrix = Array(len2 + 1).fill(null).map(() => Array(len1 + 1).fill(null));

    for (let i = 0; i <= len1; i++) matrix[0][i] = i;
    for (let j = 0; j <= len2; j++) matrix[j][0] = j;

    for (let j = 1; j <= len2; j++) {
      for (let i = 1; i <= len1; i++) {
        const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
        matrix[j][i] = Math.min(
          matrix[j - 1][i] + 1, // deletion
          matrix[j][i - 1] + 1, // insertion
          matrix[j - 1][i - 1] + cost, // substitution
        );
      }
    }

    const distance = matrix[len2][len1];
    const maxLen = Math.max(len1, len2);
    return Math.round(((maxLen - distance) / maxLen) * 100);
  }

  private determineComplianceStatus(score: number): string {
    if (score >= 80) return 'HIT';
    if (score >= 50) return 'MANUAL_REVIEW';
    return 'CLEAR';
  }

  private async calculateRiskScore(
    application: KycApplication,
    checks: ComplianceCheck[],
  ): Promise<void> {
    let totalRiskScore = 0;

    for (const check of checks) {
      switch (check.checkType) {
        case 'SANCTIONS':
          if (check.status === 'HIT') totalRiskScore += 50;
          else if (check.status === 'MANUAL_REVIEW') totalRiskScore += 25;
          break;
        case 'PEP':
          if (check.status === 'HIT') totalRiskScore += 30;
          else if (check.status === 'MANUAL_REVIEW') totalRiskScore += 15;
          break;
        case 'DOCUMENT_VALIDATION':
          totalRiskScore += check.matchScore;
          break;
      }
    }

    await this.kycApplicationRepository.update(application.id, {
      riskScore: Math.min(totalRiskScore, 100),
    });
  }

  async getComplianceChecks(kycApplicationId: string): Promise<ComplianceCheck[]> {
    return this.complianceCheckRepository.find({
      where: { kycApplicationId },
      order: { createdAt: 'DESC' },
    });
  }

  async loadWatchlistData(): Promise<void> {
    // This would typically load data from external sources
    // For demo purposes, we'll create some sample entries
    const sampleEntries = [
      {
        name: 'JOHN DOE',
        aliases: ['J DOE', 'JOHNNY DOE'],
        listType: 'SANCTIONS',
        listSource: 'UN',
        country: 'UNKNOWN',
      },
      {
        name: 'JANE SMITH',
        aliases: ['J SMITH'],
        listType: 'PEP',
        listSource: 'FINTRAC',
        country: 'CANADA',
      },
    ];

    for (const entry of sampleEntries) {
      const exists = await this.watchlistRepository.findOne({
        where: { name: entry.name, listSource: entry.listSource },
      });

      if (!exists) {
        await this.watchlistRepository.save(entry);
      }
    }

    this.logger.log('Watchlist data loaded');
  }
}