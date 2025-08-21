import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private auditRepository: Repository<AuditLog>,
  ) {}

  async log(
    userId: string,
    action: string,
    description: string,
    metadata?: any,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AuditLog> {
    const auditLog = this.auditRepository.create({
      userId,
      action,
      description,
      metadata,
      ipAddress,
      userAgent,
      isSystemGenerated: !ipAddress && !userAgent,
    });

    return this.auditRepository.save(auditLog);
  }

  async getUserAuditLogs(
    userId: string,
    limit: number = 50,
    offset: number = 0,
  ): Promise<AuditLog[]> {
    return this.auditRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  async getAuditLogsByAction(
    action: string,
    limit: number = 50,
    offset: number = 0,
  ): Promise<AuditLog[]> {
    return this.auditRepository.find({
      where: { action },
      relations: ['user'],
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  async getAllAuditLogs(
    limit: number = 50,
    offset: number = 0,
  ): Promise<AuditLog[]> {
    return this.auditRepository.find({
      relations: ['user'],
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  async getAuditLogsByDateRange(
    startDate: Date,
    endDate: Date,
    limit: number = 50,
    offset: number = 0,
  ): Promise<AuditLog[]> {
    return this.auditRepository.find({
      where: {
        createdAt: Between(startDate, endDate),
      },
      relations: ['user'],
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }
}