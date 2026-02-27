import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function GET(req: Request) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const [games]: any = await db.query(`
      SELECT id, mode, region_type, region_value, total_score, total_rounds, status, room_id, created_at
      FROM games WHERE user_id = ? AND is_deleted = 0 ORDER BY created_at DESC LIMIT 50
    `, [decoded.id]);

        return NextResponse.json(games);
    } catch (err) {
        console.error('History error:', err);
        return NextResponse.json({ error: 'Gagal mengambil riwayat' }, { status: 500 });
    }
}
