import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { KycApplication } from '../../kyc/entities/kyc-application.entity';

@Entity('compliance_checks')
export class ComplianceCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  kycApplicationId: string;

  @ManyToOne(() => KycApplication)
  @JoinColumn({ name: 'kycApplicationId' })
  kycApplication: KycApplication;

  @Column()
  checkType: string; // SANCTIONS, PEP, DOCUMENT_VALIDATION, etc.

  @Column()
  status: string; // CLEAR, HIT, MANUAL_REVIEW

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  matchScore: number;

  @Column({ type: 'json', nullable: true })
  results: any;

  @Column({ type: 'json', nullable: true })
  matchedEntries: any;

  @Column({ nullable: true })
  reviewNotes: string;

  @Column({ nullable: true, type: 'uuid' })
  reviewedBy: string;

  @Column({ nullable: true })
  reviewedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}