import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'node:path';
import { randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';

const allowed = new Set(['image/jpeg', 'image/png', 'application/pdf']);
mkdirSync('./uploads', { recursive: true });

@Controller('uploads')
export class UploadsController {
  @Post()
  @UseInterceptors(FileInterceptor('file', {
    storage: diskStorage({
      destination: (_req, _file, cb) => cb(null, './uploads'),
      filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomInt(100000, 999999)}${extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => allowed.has(file.mimetype) ? cb(null, true) : cb(new BadRequestException('Only JPEG, PNG and PDF files are allowed') as any, false),
  }))
  upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('A valid file is required in multipart field "file"');
    return { filename: file.filename, size: file.size, mimetype: file.mimetype };
  }
}
