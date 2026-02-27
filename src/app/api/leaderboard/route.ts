import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET() {
  try {
    const [rows]: any = await db.query(`
      SELECT 
        u.username, 
        SUM(g.total_score) as total_score, 
        COUNT(g.id) as games_played,
        AVG(g.total_score) as avg_score
      FROM users u
      JOIN games g ON u.id = g.user_id
      WHERE g.status = 'finished' AND g.is_deleted = 0
      GROUP BY u.id
      ORDER BY total_score DESC
      LIMIT 10
    `);

    return NextResponse.json(rows);
  } catch (err) {
    console.error('Leaderboard error:', err);
    return NextResponse.json({ error: 'Gagal mengambil leaderboard' }, { status: 500 });
  }
}
