import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, COOKIE_NAME } from '@/lib/auth';
import { COLLECTIONS, getDb } from '@/lib/mongodb';
import type { StudentRegistration } from '@/lib/types';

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

// GET /api/admin/registrations - Fetch all student registrations
export async function GET() {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const db = await getDb();
    const data = await db
      .collection<StudentRegistration>(COLLECTIONS.STUDENT_REGISTRATIONS)
      .find({}, { projection: { _id: 0 } })
      .sort({ created_at: -1 })
      .toArray();

    return NextResponse.json({ data }, { headers: NO_CACHE_HEADERS });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Failed to fetch registrations:', msg);
    return NextResponse.json({ error: 'Database query failed.' }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

// DELETE /api/admin/registrations - Delete a student registration by id
export async function DELETE(req: Request) {
  const auth = await requireAdminAuth();
  if (!auth.valid) {
    return NextResponse.json({ error: 'Unauthorized access.' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const idParam = searchParams.get('id')?.trim();

    if (!idParam) {
      return NextResponse.json({ error: 'Valid registration ID is required.' }, { status: 400 });
    }

    const db = await getDb();
    const numericId = Number(idParam);
    const filter = Number.isInteger(numericId) && String(numericId) === idParam
      ? { $or: [{ id: idParam }, { id: numericId }] }
      : { id: idParam };

    await db
      .collection<StudentRegistration>(COLLECTIONS.STUDENT_REGISTRATIONS)
      .deleteOne(filter);

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Admin DB Error] Failed to delete registration:', msg);
    return NextResponse.json({ error: 'Failed to delete record.' }, { status: 500 });
  }
}
