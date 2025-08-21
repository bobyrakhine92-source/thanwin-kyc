import { IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateKycApplicationDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}