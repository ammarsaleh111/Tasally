import { NextResponse } from 'next/server';
import { getClientIP } from '@/lib/rateLimit';
import { currentPlayerId, deletePlayer, getAllPlayers, isPlayerNameAvailable, savePlayer } from '@/lib/serverData';
import { sanitizeName, sanitizeString, isRateLimited, MAX_INPUT_LENGTHS } from '@/utils/inputSanitizer';
import { isAdminSession } from '@/server/auth';

// Rate limiting: 30 requests per minute per IP
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW = 60000;

// Max payload size (in characters)
const MAX_PAYLOAD_SIZE = 10000;

function getClientIdentifier(request) {
  const ip = getClientIP(request);
  return `players:${ip}`;
}

export async function GET(request) {
  // Rate limit check
  const clientId = getClientIdentifier(request);
  if (isRateLimited(clientId, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const nameCheck = searchParams.get('checkName');
  
  if (nameCheck) {
    // Sanitize the name being checked
    const sanitizedName = sanitizeName(nameCheck);
    
    if (!sanitizedName || sanitizedName.length < 1 || sanitizedName.length > MAX_INPUT_LENGTHS.NAME) {
      return NextResponse.json({ available: false, error: 'invalid-name' });
    }

    return NextResponse.json({ available: await isPlayerNameAvailable(sanitizedName) });
  }

  if (!(await isAdminSession())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ players: await getAllPlayers() });
}

export async function POST(request) {
  // Rate limit check
  const clientId = getClientIdentifier(request);
  if (isRateLimited(clientId, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    // Parse request with size validation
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

    const { name, createdAt, updatedAt, games } = payload || {};
    const userId = await currentPlayerId();
    if (!userId) return NextResponse.json({ error: 'Player identity required' }, { status: 403 });

    // Validate and sanitize name
    const sanitizedName = sanitizeName(name);
    if (!sanitizedName || sanitizedName.length < 1 || sanitizedName.length > MAX_INPUT_LENGTHS.NAME) {
      return NextResponse.json({ error: 'Invalid name format' }, { status: 400 });
    }

    // Validate dates if provided
    let safeCreatedAt = new Date().toISOString();
    let safeUpdatedAt = new Date().toISOString();

    if (createdAt) {
      try {
        const date = new Date(createdAt);
        if (!isNaN(date.getTime())) {
          safeCreatedAt = new Date(Math.min(Date.now(), date.getTime())).toISOString();
        }
      } catch (e) {
        // Use default
      }
    }

    if (updatedAt) {
      try {
        const date = new Date(updatedAt);
        if (!isNaN(date.getTime())) {
          safeUpdatedAt = new Date(Math.min(Date.now(), date.getTime())).toISOString();
        }
      } catch (e) {
        // Use default
      }
    }

    // Sanitize games object
    let safeGames = {};
    if (games && typeof games === 'object' && !Array.isArray(games)) {
      // Only allow specific game keys and validate structure
      const allowedGames = ['wordle', 'connections', 'crossword', 'numbers', 'trivia', 'spelling', 'strands', 'waffle', 'combinations'];
      for (const gameKey of allowedGames) {
        if (games[gameKey]) {
          // Basic validation - games data should be objects
          if (games[gameKey] && typeof games[gameKey] === 'object' && !Array.isArray(games[gameKey])) {
            safeGames[gameKey] = games[gameKey];
          }
        }
      }
    }

    await savePlayer({ userId, name: sanitizedName, createdAt: safeCreatedAt,
      updatedAt: safeUpdatedAt, games: safeGames });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[players] Could not save player data', error?.code ?? error?.name);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(request) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Rate limit check
  const clientId = getClientIdentifier(request);
  if (isRateLimited(clientId, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
    }

    // Sanitize userId
    const sanitizedUserId = sanitizeString(userId, 100);
    if (!sanitizedUserId) {
      return NextResponse.json({ error: 'Invalid userId' }, { status: 400 });
    }

    const deletedPlayer = await deletePlayer(sanitizedUserId);
    if (!deletedPlayer) return NextResponse.json({ error: 'Player not found' }, { status: 404 });

    return NextResponse.json({ 
      ok: true, 
      deletedUser: {
        userId: deletedPlayer.userId,
        name: deletedPlayer.name,
      }
    });
  } catch (error) {
    console.error('[DELETE] Error deleting player:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
