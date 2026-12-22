import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Env } from '../config/env.js';

/** The folders photos can go in. Each is a sub-folder of UPLOADS_DIR and of the /uploads/ address. */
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

/**
 * Keeps uploaded photos on this computer for now (UPLOADS_DIR), served at /uploads/... by main.ts.
 * When the app moves to AWS, only this file changes: it will put the bytes in S3 instead.
 */
@Injectable()
export class UploadsService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  /** The folder on disk, as a full path. */
  get root() {
    return resolve(this.config.get('UPLOADS_DIR', { infer: true }));
  }

  /** Saves one photo under a new random name and gives back its address. */
  async savePhoto(folder: UploadFolder, bytes: Buffer): Promise<{ url: string }> {
    const type = pictureType(bytes);
    if (!type) throw new BadRequestException({ code: 'NOT_A_PHOTO', field: 'photo', message: 'Use a JPG, PNG or WebP photo.' });
    if (bytes.length > MAX_PHOTO_BYTES) throw new BadRequestException({ code: 'TOO_LARGE', field: 'photo', message: 'This photo is too big. Use one under 2 MB.' });
    // A random name: nobody can guess other photos' addresses, and a new photo never replaces an old one.
    const name = `${randomUUID()}.${type}`;
    await mkdir(resolve(this.root, folder), { recursive: true });
    await writeFile(resolve(this.root, folder, name), bytes, { flag: 'wx' }); // wx = never overwrite
    return { url: `${this.config.get('PUBLIC_API_URL', { infer: true })}/uploads/${folder}/${name}` };
  }

  /** Deletes photos of ONE folder by their address. Anything else (another folder, not our file name) is skipped. */
  async remove(from: UploadFolder, urls: string[]): Promise<void> {
    for (const url of urls) {
      const [, folder, name] = /\/uploads\/([a-z]+)\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/.exec(url) ?? [];
      if (!name || folder !== from) continue;
      await rm(resolve(this.root, folder, name), { force: true }); // force: already gone is fine
    }
  }
}
