import { MongoClient, Db } from 'mongodb';

export const COLLECTIONS = {
  GALLERY_CATEGORIES: 'gallery_categories',
  GALLERY_IMAGES: 'gallery_images',
  STUDENT_REGISTRATIONS: 'student_registrations',
} as const;

const DEFAULT_DB_NAME = 'vishakahu_academy';

function cleanEnvValue(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '');
}

function resolveDbNameFromUri(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    const pathname = parsed.pathname.replace(/^\/+/, '').trim();
    return pathname.length > 0 ? decodeURIComponent(pathname) : null;
  } catch {
    return null;
  }
}

export function getMongoUri(): string {
  return cleanEnvValue(process.env.MONGODB_URI);
}

export function getMongoDbName(uri?: string): string {
  const explicit = cleanEnvValue(process.env.MONGODB_DB);
  if (explicit) return explicit;

  const targetUri = uri ?? getMongoUri();
  if (targetUri) {
    const fromUri = resolveDbNameFromUri(targetUri);
    if (fromUri) return fromUri;
  }

  return DEFAULT_DB_NAME;
}

declare global {
  var __vishakahuAdminMongoClientPromise: Promise<MongoClient> | undefined;
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = getMongoUri();
  if (!uri) {
    throw new Error('Missing MONGODB_URI environment variable.');
  }

  if (!globalThis.__vishakahuAdminMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    globalThis.__vishakahuAdminMongoClientPromise = client.connect().catch((err) => {
      globalThis.__vishakahuAdminMongoClientPromise = undefined;
      throw err;
    });
  }

  return globalThis.__vishakahuAdminMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const uri = getMongoUri();
  const client = await getMongoClient();
  return client.db(getMongoDbName(uri));
}
