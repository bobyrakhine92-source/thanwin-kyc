import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { KycDocument } from './kyc-document.entity';
import { KycStatus } from '../enums/kyc-status.enum';
import { RiskLevel } from '../enums/risk-level.enum';

@Entity('kyc_applications')
export class KycApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => User, (user) => user.kycApplications)
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({
    type: 'enum',
    enum: KycStatus,
    default: KycStatus.PENDING,
  })
  status: KycStatus;

  @Column({
    type: 'enum',
    enum: RiskLevel,
    default: RiskLevel.LOW,
  })
  riskLevel: RiskLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ nullable: true })
  rejectionReason: string;

  @Column({ nullable: true })
  reviewerNotes: string;

  @Column({ nullable: true, type: 'uuid' })
  reviewedBy: string;

  @Column({ nullable: true })
  reviewedAt: Date;

  @Column({ default: false })
  requiresManualReview: boolean;

  @Column({ default: 0 })
  attemptCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => KycDocument, (document) => document.kycApplication)
  documents: KycDocument[];
}