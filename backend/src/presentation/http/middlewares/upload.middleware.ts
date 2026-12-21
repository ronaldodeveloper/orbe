import multer from 'multer';
import { ValidationError } from '../../../domain/errors/domain-error';
import { isAllowedUploadMime, MAX_UPLOAD_BYTES } from '../../../infrastructure/uploads/upload.service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!isAllowedUploadMime(file.mimetype)) {
      callback(
        new ValidationError(
          'Formato não suportado. Envie imagens (JPG, PNG, WEBP, GIF), PDF, áudio ou vídeo MP4/WebM.',
        ),
      );
      return;
    }
    callback(null, true);
  },
});

export const uploadSingleFile = upload.single('file');
