import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OcrService } from './ocr.service';
import { OcrController } from './ocr.controller';
import { KycDocument } from '../kyc/entities/kyc-document.entity';
import { FileModule } from '../file/file.module';
import { AuditModule } from '../audit/audit.module';
import { KycModule } from '../kyc/kyc.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([KycDocument]),
    FileModule,
    AuditModule,
    KycModule,
  ],
  controllers: [OcrController],
  providers: [OcrService],
  exports: [OcrService],
})
export class OcrModule {}