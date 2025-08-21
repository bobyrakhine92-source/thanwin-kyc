import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { KycApplication } from './kyc-application.entity';
import { DocumentType } from '../enums/document-type.enum';

@Entity('kyc_documents')
export class KycDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  kycApplicationId: string;

  @ManyToOne(() => KycApplication, (app) => app.documents)
  @JoinColumn({ name: 'kycApplicationId' })
  kycApplication: KycApplication;

  @Column({
    type: 'enum',
    enum: DocumentType,
  })
  documentType: DocumentType;

  @Column()
  fileName: string;

  @Column()
  s3Key: string;

  @Column()
  s3Bucket: string;

  @Column({ type: 'bigint' })
  fileSize: number;

  @Column()
  mimeType: string;

  @Column()
  fileHash: string;

  @Column({ default: false })
  isProcessed: boolean;

  @Column({ default: false })
  ocrCompleted: boolean;

  @Column({ type: 'json', nullable: true })
  ocrData: any;

  @Column({ type: 'json', nullable: true })
  metadata: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}