import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function POST(req: Request) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { room_id, username } = await req.json();

        const [rooms]: any = await db.query('SELECT * FROM multiplayer_rooms WHERE id = ? AND host_id = ?', [room_id, decoded.id]);
        const room = rooms[0];
        if (!room) return NextResponse.json({ error: 'Room tidak ditemukan' }, { status: 404 });
        if (room.status !== 'waiting') return NextResponse.json({ error: 'Room sudah penuh atau selesai' }, { status: 400 });

        const [users]: any = await db.query('SELECT id, username FROM users WHERE username = ?', [username]);
        const guest = users[0];
        if (!guest) return NextResponse.json({ error: 'User tidak ditemukan' }, { status: 404 });
        if (guest.id === decoded.id) return NextResponse.json({ error: 'Tidak bisa invite diri sendiri' }, { status: 400 });

        await db.query('UPDATE multiplayer_rooms SET guest_id = ?, guest_username = ? WHERE id = ?',
            [guest.id, guest.username, room_id]);

        return NextResponse.json({ success: true, guest_username: guest.username });
    } catch (err) {
        console.error('Invite error:', err);
        return NextResponse.json({ error: 'Gagal invite user' }, { status: 500 });
    }
}
