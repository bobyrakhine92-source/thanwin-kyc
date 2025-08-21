import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as Tesseract from 'tesseract.js';
import { KycDocument } from '../kyc/entities/kyc-document.entity';
import { DocumentType } from '../kyc/enums/document-type.enum';
import { FileService } from '../file/file.service';
import { AuditService } from '../audit/audit.service';
import { KycService } from '../kyc/kyc.service';
import { KycStatus } from '../kyc/enums/kyc-status.enum';

interface ExtractedData {
  fullName?: string;
  dateOfBirth?: string;
  idNumber?: string;
  expiryDate?: string;
  province?: string;
  country?: string;
  documentNumber?: string;
  issuedDate?: string;
  confidence?: number;
  rawText?: string;
}

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);

  constructor(
    @InjectRepository(KycDocument)
    private documentRepository: Repository<KycDocument>,
    private fileService: FileService,
    private auditService: AuditService,
    private kycService: KycService,
  ) {}

  async processDocument(documentId: string): Promise<ExtractedData> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
      relations: ['kycApplication'],
    });

    if (!document) {
      throw new Error('Document not found');
    }

    if (document.ocrCompleted) {
      return document.ocrData;
    }

    try {
      // Update KYC application status
      await this.kycService.updateStatus(
        document.kycApplicationId,
        KycStatus.OCR_PENDING,
      );

      // Get document buffer
      const buffer = await this.fileService.getDocumentBuffer(documentId);

      // Perform OCR
      const extractedData = await this.extractTextFromDocument(buffer, document.documentType);

      // Validate extracted data
      const validationResult = this.validateExtractedData(extractedData, document.documentType);

      // Update document with OCR results
      await this.documentRepository.update(documentId, {
        ocrCompleted: true,
        ocrData: extractedData,
        isProcessed: true,
      });

      // Log OCR completion
      await this.auditService.log(
        document.kycApplication.userId,
        'OCR_COMPLETED',
        `OCR processing completed for document ${documentId}`,
        { documentId, extractedData, validationResult },
      );

      // Update KYC application status based on validation
      if (validationResult.isValid) {
        await this.kycService.updateStatus(
          document.kycApplicationId,
          KycStatus.OCR_VERIFIED,
        );
      } else {
        await this.kycService.updateStatus(
          document.kycApplicationId,
          KycStatus.MANUAL_REVIEW,
        );
      }

      return extractedData;
    } catch (error) {
      this.logger.error(`OCR processing failed for document ${documentId}:`, error);
      
      await this.auditService.log(
        document.kycApplication.userId,
        'OCR_FAILED',
        `OCR processing failed for document ${documentId}: ${error.message}`,
        { documentId, error: error.message },
      );

      // Mark for manual review
      await this.kycService.updateStatus(
        document.kycApplicationId,
        KycStatus.MANUAL_REVIEW,
      );

      throw error;
    }
  }

  private async extractTextFromDocument(
    buffer: Buffer,
    documentType: DocumentType,
  ): Promise<ExtractedData> {
    try {
      const { data: { text, confidence } } = await Tesseract.recognize(
        buffer,
        'eng',
        {
          logger: (m) => {
            if (m.status === 'recognizing text') {
              this.logger.log(`OCR Progress: ${Math.round(m.progress * 100)}%`);
            }
          },
        },
      );

      const extractedData: ExtractedData = {
        rawText: text,
        confidence: confidence / 100,
      };

      // Extract specific data based on document type
      switch (documentType) {
        case DocumentType.PASSPORT:
          return this.extractPassportData(text, extractedData);
        case DocumentType.DRIVERS_LICENSE:
          return this.extractDriversLicenseData(text, extractedData);
        case DocumentType.UTILITY_BILL:
          return this.extractUtilityBillData(text, extractedData);
        case DocumentType.BANK_STATEMENT:
          return this.extractBankStatementData(text, extractedData);
        default:
          return extractedData;
      }
    } catch (error) {
      this.logger.error('Tesseract OCR failed:', error);
      throw new Error('OCR processing failed');
    }
  }

  private extractPassportData(text: string, data: ExtractedData): ExtractedData {
    const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);

    // Common passport patterns
    const patterns = {
      passportNumber: /(?:Passport\s+No\.?|No\.?)\s*:?\s*([A-Z0-9]{6,9})/i,
      fullName: /(?:Name|Given\s+Name|Surname)\s*:?\s*([A-Z\s]{2,})/i,
      dateOfBirth: /(?:Date\s+of\s+Birth|DOB|Born)\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})/i,
      expiryDate: /(?:Date\s+of\s+Expiry|Expiry|Expires)\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})/i,
      country: /(?:Nationality|Country\s+Code|Issuing\s+Country)\s*:?\s*([A-Z]{2,3}|CANADA|CAN)/i,
    };

    for (const line of lines) {
      if (!data.idNumber && patterns.passportNumber.test(line)) {
        const match = line.match(patterns.passportNumber);
        if (match) data.idNumber = match[1];
      }

      if (!data.fullName && patterns.fullName.test(line)) {
        const match = line.match(patterns.fullName);
        if (match) data.fullName = match[1].trim();
      }

      if (!data.dateOfBirth && patterns.dateOfBirth.test(line)) {
        const match = line.match(patterns.dateOfBirth);
        if (match) data.dateOfBirth = this.standardizeDateFormat(match[1]);
      }

      if (!data.expiryDate && patterns.expiryDate.test(line)) {
        const match = line.match(patterns.expiryDate);
        if (match) data.expiryDate = this.standardizeDateFormat(match[1]);
      }

      if (!data.country && patterns.country.test(line)) {
        const match = line.match(patterns.country);
        if (match) data.country = match[1].toUpperCase();
      }
    }

    return data;
  }

  private extractDriversLicenseData(text: string, data: ExtractedData): ExtractedData {
    const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);

    // Canadian provinces
    const provinces = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'ON', 'PE', 'QC', 'SK', 'NT', 'NU', 'YT'];

    const patterns = {
      licenseNumber: /(?:Licence\s+No\.?|DL\s+No\.?|ID\s+No\.?)\s*:?\s*([A-Z0-9\-]{8,15})/i,
      fullName: /(?:Name|Holder)\s*:?\s*([A-Z\s]{2,})/i,
      dateOfBirth: /(?:Date\s+of\s+Birth|DOB|Born)\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})/i,
      expiryDate: /(?:Expires?|Expiry|Valid\s+Until)\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})/i,
      province: new RegExp(`(?:Province|Prov\\.?)\\s*:?\\s*(${provinces.join('|')})`, 'i'),
    };

    for (const line of lines) {
      if (!data.idNumber && patterns.licenseNumber.test(line)) {
        const match = line.match(patterns.licenseNumber);
        if (match) data.idNumber = match[1];
      }

      if (!data.fullName && patterns.fullName.test(line)) {
        const match = line.match(patterns.fullName);
        if (match) data.fullName = match[1].trim();
      }

      if (!data.dateOfBirth && patterns.dateOfBirth.test(line)) {
        const match = line.match(patterns.dateOfBirth);
        if (match) data.dateOfBirth = this.standardizeDateFormat(match[1]);
      }

      if (!data.expiryDate && patterns.expiryDate.test(line)) {
        const match = line.match(patterns.expiryDate);
        if (match) data.expiryDate = this.standardizeDateFormat(match[1]);
      }

      if (!data.province && patterns.province.test(line)) {
        const match = line.match(patterns.province);
        if (match) data.province = match[1].toUpperCase();
      }
    }

    data.country = 'CANADA';
    return data;
  }

  private extractUtilityBillData(text: string, data: ExtractedData): ExtractedData {
    const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);

    // Look for name and address information
    const patterns = {
      fullName: /(?:Bill\s+To|Account\s+Holder|Customer\s+Name)\s*:?\s*([A-Z\s]{2,})/i,
      accountNumber: /(?:Account\s+No\.?|Customer\s+No\.?)\s*:?\s*([0-9\-]{8,20})/i,
      billDate: /(?:Bill\s+Date|Statement\s+Date|Date)\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})/i,
    };

    for (const line of lines) {
      if (!data.fullName && patterns.fullName.test(line)) {
        const match = line.match(patterns.fullName);
        if (match) data.fullName = match[1].trim();
      }

      if (!data.documentNumber && patterns.accountNumber.test(line)) {
        const match = line.match(patterns.accountNumber);
        if (match) data.documentNumber = match[1];
      }

      if (!data.issuedDate && patterns.billDate.test(line)) {
        const match = line.match(patterns.billDate);
        if (match) data.issuedDate = this.standardizeDateFormat(match[1]);
      }
    }

    return data;
  }

  private extractBankStatementData(text: string, data: ExtractedData): ExtractedData {
    const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0);

    const patterns = {
      fullName: /(?:Account\s+Holder|Customer\s+Name|Name)\s*:?\s*([A-Z\s]{2,})/i,
      accountNumber: /(?:Account\s+No\.?|Account\s+Number)\s*:?\s*([0-9\-]{8,20})/i,
      statementDate: /(?:Statement\s+Date|Date|Period)\s*:?\s*(\d{2}[-/]\d{2}[-/]\d{4}|\d{4}[-/]\d{2}[-/]\d{2})/i,
    };

    for (const line of lines) {
      if (!data.fullName && patterns.fullName.test(line)) {
        const match = line.match(patterns.fullName);
        if (match) data.fullName = match[1].trim();
      }

      if (!data.documentNumber && patterns.accountNumber.test(line)) {
        const match = line.match(patterns.accountNumber);
        if (match) data.documentNumber = match[1];
      }

      if (!data.issuedDate && patterns.statementDate.test(line)) {
        const match = line.match(patterns.statementDate);
        if (match) data.issuedDate = this.standardizeDateFormat(match[1]);
      }
    }

    return data;
  }

  private standardizeDateFormat(dateStr: string): string {
    // Convert various date formats to YYYY-MM-DD
    const formats = [
      /(\d{2})[-/](\d{2})[-/](\d{4})/, // DD/MM/YYYY or MM/DD/YYYY
      /(\d{4})[-/](\d{2})[-/](\d{2})/, // YYYY/MM/DD
    ];

    for (const format of formats) {
      const match = dateStr.match(format);
      if (match) {
        if (format === formats[0]) {
          // Assume DD/MM/YYYY format for Canadian documents
          return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
        } else {
          return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
        }
      }
    }

    return dateStr; // Return as-is if no pattern matches
  }

  private validateExtractedData(data: ExtractedData, documentType: DocumentType): any {
    const errors = [];
    const warnings = [];

    // Check confidence level
    if (data.confidence && data.confidence < 0.7) {
      warnings.push('Low OCR confidence detected');
    }

    // Validate required fields based on document type
    switch (documentType) {
      case DocumentType.PASSPORT:
      case DocumentType.DRIVERS_LICENSE:
        if (!data.fullName) errors.push('Full name not found');
        if (!data.dateOfBirth) errors.push('Date of birth not found');
        if (!data.idNumber) errors.push('ID number not found');
        if (!data.expiryDate) errors.push('Expiry date not found');
        
        // Check if document is expired
        if (data.expiryDate && new Date(data.expiryDate) < new Date()) {
          errors.push('Document has expired');
        }
        break;

      case DocumentType.UTILITY_BILL:
      case DocumentType.BANK_STATEMENT:
        if (!data.fullName) errors.push('Full name not found');
        if (!data.issuedDate) errors.push('Document date not found');

        // Check if document is too old (older than 3 months)
        if (data.issuedDate) {
          const threeMonthsAgo = new Date();
          threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
          if (new Date(data.issuedDate) < threeMonthsAgo) {
            errors.push('Document is older than 3 months');
          }
        }
        break;
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }
}