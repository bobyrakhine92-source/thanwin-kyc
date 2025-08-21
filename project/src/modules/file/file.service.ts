import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as AWS from 'aws-sdk';
import * as crypto from 'crypto';
import * as sharp from 'sharp';
import { KycDocument } from '../kyc/entities/kyc-document.entity';
import { DocumentType } from '../kyc/enums/document-type.enum';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class FileService {
  private s3: AWS.S3;
  private bucketName: string;

  constructor(
    @InjectRepository(KycDocument)
    private documentRepository: Repository<KycDocument>,
    private configService: ConfigService,
    private auditService: AuditService,
  ) {
    this.s3 = new AWS.S3({
      accessKeyId: this.configService.get('AWS_ACCESS_KEY_ID'),
      secretAccessKey: this.configService.get('AWS_SECRET_ACCESS_KEY'),
      region: this.configService.get('AWS_REGION', 'ca-central-1'),
    });
    this.bucketName = this.configService.get('AWS_S3_BUCKET_NAME');
  }

  async uploadDocument(
    file: Express.Multer.File,
    kycApplicationId: string,
    documentType: DocumentType,
    userId: string,
  ): Promise<KycDocument> {
    // Validate file
    this.validateFile(file, documentType);

    // Generate file hash
    const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');

    // Check for duplicate uploads
    const existingDocument = await this.documentRepository.findOne({
      where: { fileHash },
    });

    if (existingDocument) {
      throw new BadRequestException('This document has already been uploaded');
    }

    // Process image if needed
    let processedBuffer = file.buffer;
    if (this.isImageFile(file.mimetype)) {
      processedBuffer = await this.processImage(file.buffer);
    }

    // Generate S3 key
    const s3Key = this.generateS3Key(kycApplicationId, documentType, file.originalname);

    try {
      // Upload to S3
      await this.s3
        .upload({
          Bucket: this.bucketName,
          Key: s3Key,
          Body: processedBuffer,
          ContentType: file.mimetype,
          ServerSideEncryption: 'AES256',
          Metadata: {
            'original-name': file.originalname,
            'document-type': documentType,
            'kyc-application-id': kycApplicationId,
            'user-id': userId,
          },
        })
        .promise();

      // Save document record
      const document = this.documentRepository.create({
        kycApplicationId,
        documentType,
        fileName: file.originalname,
        s3Key,
        s3Bucket: this.bucketName,
        fileSize: file.size,
        mimeType: file.mimetype,
        fileHash,
      });

      const savedDocument = await this.documentRepository.save(document);

      await this.auditService.log(
        userId,
        'DOCUMENT_UPLOADED',
        `Document uploaded: ${documentType}`,
        { documentId: savedDocument.id, fileName: file.originalname },
      );

      return savedDocument;
    } catch (error) {
      console.error('S3 upload error:', error);
      throw new InternalServerErrorException('Failed to upload document');
    }
  }

  async getSignedUrl(documentId: string, userId: string): Promise<string> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
      relations: ['kycApplication'],
    });

    if (!document) {
      throw new BadRequestException('Document not found');
    }

    // Check access permissions
    if (document.kycApplication.userId !== userId) {
      throw new BadRequestException('Access denied');
    }

    try {
      const signedUrl = this.s3.getSignedUrl('getObject', {
        Bucket: this.bucketName,
        Key: document.s3Key,
        Expires: 3600, // 1 hour
      });

      await this.auditService.log(
        userId,
        'DOCUMENT_ACCESSED',
        `Document accessed: ${documentId}`,
      );

      return signedUrl;
    } catch (error) {
      console.error('Error generating signed URL:', error);
      throw new InternalServerErrorException('Failed to generate signed URL');
    }
  }

  async getDocumentBuffer(documentId: string): Promise<Buffer> {
    const document = await this.documentRepository.findOne({
      where: { id: documentId },
    });

    if (!document) {
      throw new BadRequestException('Document not found');
    }

    try {
      const result = await this.s3
        .getObject({
          Bucket: this.bucketName,
          Key: document.s3Key,
        })
        .promise();

      return result.Body as Buffer;
    } catch (error) {
      console.error('Error downloading document:', error);
      throw new InternalServerErrorException('Failed to download document');
    }
  }

  private validateFile(file: Express.Multer.File, documentType: DocumentType): void {
    const maxSize = 10 * 1024 * 1024; // 10MB
    const allowedTypes = {
      [DocumentType.PASSPORT]: ['image/jpeg', 'image/png', 'application/pdf'],
      [DocumentType.DRIVERS_LICENSE]: ['image/jpeg', 'image/png', 'application/pdf'],
      [DocumentType.UTILITY_BILL]: ['image/jpeg', 'image/png', 'application/pdf'],
      [DocumentType.BANK_STATEMENT]: ['image/jpeg', 'image/png', 'application/pdf'],
      [DocumentType.SELFIE]: ['image/jpeg', 'image/png'],
    };

    if (file.size > maxSize) {
      throw new BadRequestException('File size exceeds 10MB limit');
    }

    if (!allowedTypes[documentType].includes(file.mimetype)) {
      throw new BadRequestException(
        `Invalid file type for ${documentType}. Allowed types: ${allowedTypes[documentType].join(', ')}`,
      );
    }
  }

  private async processImage(buffer: Buffer): Promise<Buffer> {
    try {
      return await sharp(buffer)
        .resize(2048, 2048, { 
          fit: 'inside', 
          withoutEnlargement: true 
        })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch (error) {
      console.error('Image processing error:', error);
      return buffer; // Return original if processing fails
    }
  }

  private isImageFile(mimetype: string): boolean {
    return mimetype.startsWith('image/');
  }

  private generateS3Key(
    kycApplicationId: string,
    documentType: string,
    originalName: string,
  ): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const randomId = crypto.randomBytes(8).toString('hex');
    const extension = originalName.split('.').pop();
    
    return `kyc/${kycApplicationId}/${documentType}/${timestamp}-${randomId}.${extension}`;
  }
}