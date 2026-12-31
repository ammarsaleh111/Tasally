import { NextResponse } from 'next/server';
import { getClientIP } from '@/lib/rateLimit';
import { currentPlayerId, getActivePlayers, saveActivity } from '@/lib/serverData';
import { isAdminSession } from '@/server/auth';
import { sanitizeName, sanitizeString, isRateLimited } from '@/utils/inputSanitizer';

// Rate limiting
const RATE_LIMIT_MAX = 50;
const RATE_LIMIT_WINDOW = 60000;
const MAX_PAYLOAD_SIZE = 5000;

function getClientIdentifier(request) {
  const ip = getClientIP(request);
  return `activity:${ip}`;
}

export async function GET(request) {
  const clientId = getClientIdentifier(request);
  if (isRateLimited(clientId, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
    return NextResponse.json({ ok: true, throttled: true, sessions: [] });
  }

  if (!(await isAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ sessions: await getActivePlayers() });
}

export async function POST(request) {
  const clientId = getClientIdentifier(request);
  if (isRateLimited(clientId, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    // Validate payload size
    const contentLength = request.headers.get('content-length');
    if (contentLength && parseInt(contentLength) > MAX_PAYLOAD_SIZE) {
      return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
    }

    let payload;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > MAX_PAYLOAD_SIZE) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
      payload = JSON.parse(raw);
    } catch (error) {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const { name, event } = payload || {};
    const userId = await currentPlayerId();
    if (!userId) return NextResponse.json({ error: 'Player identity required' }, { status: 403 });

    if (!event || typeof event !== 'object') {
      return NextResponse.json({ error: 'Missing or invalid event' }, { status: 400 });
    }

    // Sanitize name
    const sanitizedName = name ? sanitizeName(name) : 'Anonymous';
    const safeName = sanitizedName || 'Anonymous';

    const page = sanitizeString(event.page, 100) || 'unknown';
    const game = event.game ? sanitizeString(event.game, 50) : null;
    const timestamp = new Date(event.timestamp ?? Date.now()).getTime();
    const seenAt = new Date(Number.isFinite(timestamp) ? Math.min(timestamp, Date.now()) : Date.now());
    await saveActivity(userId, safeName, page, game, seenAt);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[activity] Could not save player data', error?.code ?? error?.name);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
