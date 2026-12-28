import { isAdminSession } from '@/server/auth';
import { getActivePlayers, getAllPlayers } from '@/lib/serverData';

export async function GET() {
  if (!(await isAdminSession())) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const [active, players] = await Promise.all([getActivePlayers(), getAllPlayers()]);
    const gameDistribution = {};
    for (const player of active) {
      if (player.currentGame) gameDistribution[player.currentGame] = (gameDistribution[player.currentGame] ?? 0) + 1;
    }

    return Response.json({
      metrics: {
        activePlayers: active.length,
        activeGames: Object.keys(gameDistribution).length,
        gameDistribution,
        sessions: active.map(player => ({
          id: player.userId.slice(0, 8) + '...',
          name: player.name,
          currentGame: player.currentGame,
          lastSeen: new Date(player.lastSeen).getTime(),
        })),
        liveGames: [],
      },
      players,
      timestamp: Date.now(),
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[Poll] Error:', error);
    return Response.json({ error: 'Failed to fetch data' }, { status: 500 });
  }
}
