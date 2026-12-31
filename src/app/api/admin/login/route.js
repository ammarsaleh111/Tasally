import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  ensureAdminAccount,
  verifyAdminCredentials,
  createAdminSession,
  validateAdminSession,
  invalidateAdminSession,
} from '@/lib/adminAuth';
import { checkRateLimit, getClientIP, rateLimitResponse } from '@/lib/rateLimit';

const COOKIE_NAME = 'admin_session';
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};


export async function GET(request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const authenticated = await validateAdminSession(token);
  return NextResponse.json({ authenticated });
}

export async function POST(request) {
  const clientIp = getClientIP(request);
  const limit = await checkRateLimit('admin:login:' + clientIp, 5, 900);
  if (!limit.allowed) return rateLimitResponse(limit, '/api/admin/login', clientIp);
  let body;
  try {
    body = await request.json();
  } catch (error) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const { username, password } = body || {};

  await ensureAdminAccount();

  // Validate input
  if (!username || !password) {
    return NextResponse.json({ error: 'Missing credentials' }, { status: 400 });
  }

  // Sanitize username only — never sanitize passwords (BUG-005: escapeHtml mutates special chars)
  const cleanUsername = typeof username === 'string' ? username.trim() : '';
  const cleanPassword = password; // passwords compared raw against stored value

  if (!cleanUsername || !cleanPassword) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 400 });
  }

  // Verify credentials
  const isValid = await verifyAdminCredentials(cleanUsername, cleanPassword);
  
  if (!isValid) {
    
    // Generic error message to prevent enumeration
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }

  // Success - clear failed attempts

  const sessionToken = await createAdminSession();
  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, sessionToken, {
    ...COOKIE_OPTIONS,
    maxAge: 60 * 60 * 6,
  });
  
  return response;
}

export async function DELETE() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  
  if (token) {
    try { await invalidateAdminSession(token); } catch { return NextResponse.json({ error: 'Logout could not be confirmed. Retry.' }, { status: 503 }); }
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete(COOKIE_NAME);
  
  return response;
}
