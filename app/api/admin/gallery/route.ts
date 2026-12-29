import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, COOKIE_NAME } from '@/lib/auth';
import { COLLECTIONS, getDb } from '@/lib/mongodb';
import type { GalleryImage } from '@/lib/types';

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

// GET /api/admin/gallery - Fetch all gallery photos
export async function GET() {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const db = await getDb();
    const data = await db
      .collection<GalleryImage>(COLLECTIONS.GALLERY_IMAGES)
      .find({}, { projection: { _id: 0 } })
      .sort({ is_pinned: -1, created_at: -1 })
      .toArray();

    return NextResponse.json({ data }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Failed to fetch gallery photos:', msg);
    return NextResponse.json({ error: 'Database query failed.' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

// POST /api/admin/gallery - Add new uploaded photo
export async function POST(req: Request) {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || !body.public_id || !body.secure_url) {
      return NextResponse.json({ error: 'Missing public_id or secure_url.' }, { status: 400 });
    }

    const { public_id, secure_url, category } = body;
    const db = await getDb();

    const record: GalleryImage = {
      id: crypto.randomUUID(),
      public_id: String(public_id),
      secure_url: String(secure_url),
      category: category ? String(category) : 'dojo',
      is_pinned: false,
      created_at: new Date().toISOString(),
    };

    await db
      .collection<GalleryImage>(COLLECTIONS.GALLERY_IMAGES)
      .insertOne(record);

    return NextResponse.json({ success: true, data: record });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Insert photo failed:', msg);
    return NextResponse.json({ error: 'Failed to record image upload.' }, { status: 500 });
  }
}

// PATCH /api/admin/gallery - Update photo category or pin status
export async function PATCH(req: Request) {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || !body.id) {
      return NextResponse.json({ error: 'Image ID is required.' }, { status: 400 });
    }

    const { id, category, is_pinned } = body;
    const updates: Partial<GalleryImage> = {};

    if (category !== undefined) updates.category = String(category);
    if (is_pinned !== undefined) updates.is_pinned = Boolean(is_pinned);

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update.' }, { status: 400 });
    }

    const db = await getDb();
    await db
      .collection<GalleryImage>(COLLECTIONS.GALLERY_IMAGES)
      .updateOne({ id: String(id) }, { $set: updates });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Update photo failed:', msg);
    return NextResponse.json({ error: 'Failed to update image.' }, { status: 500 });
  }
}

// DELETE /api/admin/gallery - Delete photo by id
export async function DELETE(req: Request) {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Image ID is required.' }, { status: 400 });
    }

    const db = await getDb();
    await db
      .collection<GalleryImage>(COLLECTIONS.GALLERY_IMAGES)
      .deleteOne({ id: String(id) });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Delete photo failed:', msg);
    return NextResponse.json({ error: 'Failed to delete image.' }, { status: 500 });
  }
}
