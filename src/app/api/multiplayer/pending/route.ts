import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function GET(req: Request) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const [rooms]: any = await db.query(`
      SELECT id, host_username, region_type, region_value, created_at
      FROM multiplayer_rooms
      WHERE guest_id = ? AND status = 'waiting'
      ORDER BY created_at DESC
    `, [decoded.id]);

        return NextResponse.json(rooms);
    } catch (err) {
        console.error('Pending invitations error:', err);
        return NextResponse.json({ error: 'Gagal mengambil undangan' }, { status: 500 });
    }
}
