import { GetObjectCommand, DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { ServiceUnavailableException } from '@nestjs/common';
import { mongo, type Connection } from 'mongoose';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const { Binary } = mongo;
type Binary = InstanceType<typeof mongo.Binary>;

/** A place that keeps photos. `key` is always "<folder>/<random name>.<type>", made by UploadsService. */
export interface PhotoStore {
  save(key: string, bytes: Buffer, contentType: string): Promise<void>;
  /** The photo's bytes, or null when there is no such photo. */
  read(key: string): Promise<Buffer | null>;
  /** Deletes a photo. Already gone is fine. */
  remove(key: string): Promise<void>;
}

/** Photos in a folder on this computer (development, or a server with its own disk). */
export class DiskPhotoStore implements PhotoStore {
  constructor(private readonly root: string) {}

  async save(key: string, bytes: Buffer) {
    const path = resolve(this.root, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: 'wx' }); // wx = never overwrite
  }

  async read(key: string) {
    try {
      return await readFile(resolve(this.root, key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async remove(key: string) {
    await rm(resolve(this.root, key), { force: true });
  }
}

/** All photos together may take this much in MongoDB: the free Atlas plan has 512 MB for everything. */
const MONGO_LIMIT = 200 * 1024 * 1024;

interface PhotoDoc { _id: string; bytes: Binary; size: number; at: Date }

/**
 * Photos in the MongoDB collection "photos". For Vercel, which has no disk that lasts: free, and nothing new to sign up for.
 * Fine for a small shop. A busy one sets S3_BUCKET.
 */
export class MongoPhotoStore implements PhotoStore {
  constructor(private readonly db: Connection) {}

  private get photos() { return this.db.collection<PhotoDoc>('photos'); }

  async save(key: string, bytes: Buffer) {
    if ((await this.used()) + bytes.length > MONGO_LIMIT) {
      throw new ServiceUnavailableException({ code: 'NO_PHOTO_SPACE', message: 'There is no space left for new photos. Tell the ZapKart team.' });
    }
    await this.photos.insertOne({ _id: key, bytes: new Binary(bytes), size: bytes.length, at: new Date() });
  }

  /** Bytes in use. MongoDB keeps this count itself, so no photo has to be read for it. */
  private async used(): Promise<number> {
    try {
      const [stats] = await this.photos.aggregate<{ storageStats: { size: number } }>([{ $collStats: { storageStats: {} } }]).toArray();
      return stats?.storageStats.size ?? 0;
    } catch (error) {
      if ((error as { codeName?: string }).codeName === 'NamespaceNotFound') return 0; // the very first photo
      throw error;
    }
  }

  async read(key: string) {
    const photo = await this.photos.findOne({ _id: key }, { promoteBuffers: true });
    return photo ? Buffer.from(photo.bytes as unknown as Buffer) : null;
  }

  async remove(key: string) {
    await this.photos.deleteOne({ _id: key });
  }
}

interface S3Settings {
  bucket: string;
  region: string;
  /** Only for other services that speak the S3 language. Leave out for AWS. */
  endpoint?: string;
  /** The other service's keys. Leave out for AWS. */
  accessKey?: string;
  secretKey?: string;
}

/**
 * Photos in a private S3 bucket. Only this API can read it; shoppers get the photos through /uploads/...
 * No keys needed on AWS: there the server's IAM role gives the SDK short-lived ones by itself.
 */
export class S3PhotoStore implements PhotoStore {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor({ bucket, region, endpoint, accessKey, secretKey }: S3Settings) {
    this.bucket = bucket;
    this.s3 = new S3Client({
      region,
      ...(accessKey && secretKey ? { credentials: { accessKeyId: accessKey, secretAccessKey: secretKey } } : {}),
      // Other services often don't know AWS's newer addresses and checksums, so keep to the basics there.
      ...(endpoint ? { endpoint, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED' } : {}),
    });
  }

  async save(key: string, bytes: Buffer, contentType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: bytes, ContentType: contentType }));
  }

  async read(key: string) {
    try {
      const { Body } = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return Body ? Buffer.from(await Body.transformToByteArray()) : null;
    } catch (error) {
      if ((error as Error).name === 'NoSuchKey') return null;
      throw error;
    }
  }

  async remove(key: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
