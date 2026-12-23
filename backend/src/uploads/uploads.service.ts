import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { extname, resolve } from 'node:path';
import type { RequestHandler } from 'express';
import type { Env } from '../config/env.js';
import { onVercel } from '../common/jobs.js';
import { DiskPhotoStore, NoPhotoStore, S3PhotoStore, type PhotoStore } from './photo-store.js';

/** The folders photos can go in. Each is a sub-folder of the photo store and of the /uploads/ address. */
export const uploadFolders = ['products', 'categories', 'tickets'] as const;
export type UploadFolder = (typeof uploadFolders)[number];

/** Largest photo we keep: 2 MB. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/**
 * What kind of picture the bytes really are, from their first bytes ("magic numbers").
 * The file name and the type the browser says can be anything, so we never trust them.
 */
function pictureType(bytes: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const contentTypes: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

/** Our own photo names only: "products/<random id>.webp". Nothing else is ever read or deleted. */
const PHOTO_KEY = /^(products|categories|tickets)\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/;

/**
 * Checks and names uploaded photos, and serves them at /uploads/... (main.ts).
 * The bytes are kept in S3 when S3_BUCKET is set, and otherwise on this computer (UPLOADS_DIR).
 * The photo's address is the same either way, so moving from one to the other changes nothing in the databases.
 */
@Injectable()
export class UploadsService {
  private readonly logger = new Logger('Uploads');
  private readonly store: PhotoStore;

  constructor(private readonly config: ConfigService<Env, true>) {
    const bucket = config.get('S3_BUCKET', { infer: true });
    this.store = bucket
      ? new S3PhotoStore({ bucket, region: config.get('S3_REGION', { infer: true }), endpoint: config.get('S3_ENDPOINT', { infer: true }), accessKey: config.get('S3_ACCESS_KEY', { infer: true }), secretKey: config.get('S3_SECRET_KEY', { infer: true }) })
      : onVercel ? new NoPhotoStore()
      : new DiskPhotoStore(resolve(config.get('UPLOADS_DIR', { infer: true })));
    this.logger.log(bucket ? `Photos are kept in the S3 bucket ${bucket}` : onVercel ? 'No S3_BUCKET: photos can’t be uploaded' : 'Photos are kept on this computer');
  }

  /** Answers GET /uploads/<folder>/<name> with the photo. Read-only: every other address is a plain 404. */
  serve(): RequestHandler {
    return async (req, res) => {
      const key = req.path.slice(1);
      const missing = () => res.status(404).json({ code: 'NOT_FOUND', message: 'This photo does not exist.' });
      if (!['GET', 'HEAD'].includes(req.method) || !PHOTO_KEY.test(key)) return void missing();
      try {
        const bytes = await this.store.read(key);
        if (!bytes) return void missing();
        // helmet allows same-site use only. The website and admin have other addresses, so allow them to show it.
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        // Names are random and never reused, so browsers may keep a photo for a year.
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.type(contentTypes[extname(key)]!).send(bytes);
      } catch (error) {
        this.logger.error(`Could not read the photo ${key}: ${(error as Error).name}: ${(error as Error).message}`);
        res.status(502).json({ code: 'PHOTO_UNAVAILABLE', message: 'This photo can’t be shown right now.' });
      }
    };
  }

  /** Saves one photo under a new random name and gives back its address. */
  async savePhoto(folder: UploadFolder, bytes: Buffer): Promise<{ url: string }> {
    const type = pictureType(bytes);
    if (!type) throw new BadRequestException({ code: 'NOT_A_PHOTO', field: 'photo', message: 'Use a JPG, PNG or WebP photo.' });
    if (bytes.length > MAX_PHOTO_BYTES) throw new BadRequestException({ code: 'TOO_LARGE', field: 'photo', message: 'This photo is too big. Use one under 2 MB.' });
    // A random name: nobody can guess other photos' addresses, and a new photo never replaces an old one.
    const name = `${randomUUID()}.${type}`;
    await this.store.save(`${folder}/${name}`, bytes, contentTypes[`.${type}`]!);
    return { url: `${this.config.get('PUBLIC_API_URL', { infer: true })}/uploads/${folder}/${name}` };
  }

  /** Deletes photos of ONE folder by their address. Anything else (another folder, not our file name) is skipped. */
  async remove(from: UploadFolder, urls: string[]): Promise<void> {
    for (const url of urls) {
      const key = url.split('/uploads/').at(-1)!;
      if (!PHOTO_KEY.test(key) || !key.startsWith(`${from}/`)) continue;
      await this.store.remove(key);
    }
  }
}
