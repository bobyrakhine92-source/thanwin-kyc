import {
  Controller,
  Post,
  Get,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { FileService } from './file.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GetUser } from '../auth/decorators/get-user.decorator';
import { User } from '../user/entities/user.entity';
import { DocumentType } from '../kyc/enums/document-type.enum';

@ApiTags('File Upload')
@Controller('files')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FileController {
  constructor(private readonly fileService: FileService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload KYC document' })
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Query('kycApplicationId') kycApplicationId: string,
    @Query('documentType') documentType: DocumentType,
    @GetUser() user: User,
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    if (!kycApplicationId) {
      throw new BadRequestException('KYC application ID is required');
    }

    if (!documentType || !Object.values(DocumentType).includes(documentType)) {
      throw new BadRequestException('Valid document type is required');
    }

    return this.fileService.uploadDocument(
      file,
      kycApplicationId,
      documentType,
      user.id,
    );
  }

  @Get(':id/signed-url')
  @ApiOperation({ summary: 'Get signed URL for document access' })
  async getSignedUrl(@Param('id') id: string, @GetUser() user: User) {
    const signedUrl = await this.fileService.getSignedUrl(id, user.id);
    return { signedUrl };
  }
}