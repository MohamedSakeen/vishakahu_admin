import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, COOKIE_NAME } from '@/lib/auth';
import { COLLECTIONS, getDb } from '@/lib/mongodb';
import type { GalleryCategory } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

async function requireAdminAuth() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

// GET /api/admin/categories - Fetch all categories
export async function GET() {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const db = await getDb();
    const data = await db
      .collection<GalleryCategory>(COLLECTIONS.GALLERY_CATEGORIES)
      .find({}, { projection: { _id: 0 } })
      .sort({ created_at: 1 })
      .toArray();

    return NextResponse.json({ data }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Failed to fetch categories:', msg);
    return NextResponse.json({ error: 'Database query failed.' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

// POST /api/admin/categories - Create new category
export async function POST(req: Request) {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const name = body?.name ? String(body.name).trim().toLowerCase() : '';

    if (!name || name.length < 2 || name.length > 50) {
      return NextResponse.json({ error: 'Valid category name is required.' }, { status: 400 });
    }

    const db = await getDb();
    const record: GalleryCategory = {
      id: crypto.randomUUID(),
      name,
      created_at: new Date().toISOString(),
    };

    await db
      .collection<GalleryCategory>(COLLECTIONS.GALLERY_CATEGORIES)
      .insertOne(record);

    return NextResponse.json({ success: true, data: record });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return NextResponse.json({ error: 'Category already exists.' }, { status: 409 });
    }
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Insert category failed:', msg);
    return NextResponse.json({ error: 'Failed to create category.' }, { status: 500 });
  }
}

// DELETE /api/admin/categories - Delete category
export async function DELETE(req: Request) {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const categoryName = searchParams.get('name');

    if (!categoryName) {
      return NextResponse.json({ error: 'Category name is required.' }, { status: 400 });
    }

    const db = await getDb();

    // 1. Move existing images to 'unlabeled'
    await db
      .collection(COLLECTIONS.GALLERY_IMAGES)
      .updateMany({ category: categoryName }, { $set: { category: 'unlabeled' } });

    // 2. Delete category document
    await db
      .collection<GalleryCategory>(COLLECTIONS.GALLERY_CATEGORIES)
      .deleteOne({ name: categoryName });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Delete category failed:', msg);
    return NextResponse.json({ error: 'Failed to delete category.' }, { status: 500 });
  }
}
