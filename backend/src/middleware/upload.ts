import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const isCloudinaryConfigured = Boolean(
  env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret,
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
  });
}

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface UploadedPhoto {
  url: string;
  storage: 'cloudinary' | 'local';
  publicId?: string;
  filePath?: string;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per file
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
    }
  },
});

/**
 * Validates image type by inspecting file magic bytes rather than trusting mimetype alone.
 */
export function detectImageExtensionFromMagicBytes(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: "RIFF" at 0..3 and "WEBP" at 8..11
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export function uploadComplaintPhotos(req: Request, res: Response, next: NextFunction): void {
  upload.array('photos', 5)(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        res.status(400).json({ message: `Upload error: ${err.message}` });
        return;
      }
      const message = err instanceof Error ? err.message : 'Invalid file upload';
      res.status(400).json({ message });
      return;
    }

    const files = req.files as Express.Multer.File[] | undefined;
    if (files && files.length > 0) {
      for (const file of files) {
        if (!detectImageExtensionFromMagicBytes(file.buffer)) {
          res.status(400).json({
            message: `File "${file.originalname}" failed magic-byte validation (must be JPEG, PNG, or WebP)`,
          });
          return;
        }
      }
    }

    next();
  });
}

function uploadBufferToCloudinary(buffer: Buffer): Promise<UploadedPhoto> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'civic-complaints', resource_type: 'image' },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Cloudinary upload failed'));
          return;
        }
        resolve({
          url: result.secure_url,
          storage: 'cloudinary',
          publicId: result.public_id,
        });
      },
    );
    stream.end(buffer);
  });
}

async function saveBufferLocally(
  buffer: Buffer,
  ext: 'jpg' | 'png' | 'webp',
): Promise<UploadedPhoto> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const filePath = path.join(UPLOADS_DIR, filename);
  await fs.writeFile(filePath, buffer);
  return {
    url: `/uploads/${filename}`,
    storage: 'local',
    filePath,
  };
}

export async function persistUploadedPhotos(
  files: Express.Multer.File[] | undefined,
): Promise<UploadedPhoto[]> {
  if (!files || files.length === 0) {
    return [];
  }

  const uploaded: UploadedPhoto[] = [];
  try {
    for (const file of files) {
      const ext = detectImageExtensionFromMagicBytes(file.buffer);
      if (!ext) {
        throw new Error(`Invalid image magic bytes for file "${file.originalname}"`);
      }

      if (isCloudinaryConfigured) {
        uploaded.push(await uploadBufferToCloudinary(file.buffer));
      } else {
        uploaded.push(await saveBufferLocally(file.buffer, ext));
      }
    }
    return uploaded;
  } catch (error) {
    await cleanupUploadedPhotos(uploaded);
    throw error;
  }
}

export async function cleanupUploadedPhotos(photos: UploadedPhoto[]): Promise<void> {
  await Promise.allSettled(
    photos.map(async (photo) => {
      if (photo.storage === 'cloudinary' && photo.publicId) {
        await cloudinary.uploader.destroy(photo.publicId);
      } else if (photo.storage === 'local' && photo.filePath) {
        await fs.unlink(photo.filePath);
      }
    }),
  );
}
