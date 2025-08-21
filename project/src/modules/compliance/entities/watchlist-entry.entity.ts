import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('watchlist_entries')
export class WatchlistEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'text', array: true, default: [] })
  aliases: string[];

  @Column()
  listType: string; // PEP, SANCTIONS, etc.

  @Column()
  listSource: string; // UN, OFAC, FINTRAC, etc.

  @Column({ nullable: true })
  country: string;

  @Column({ nullable: true })
  dateOfBirth: Date;

  @Column({ type: 'json', nullable: true })
  additionalData: any;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}