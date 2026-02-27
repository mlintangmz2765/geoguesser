import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function POST(req: Request) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { room_id } = await req.json();

        const [rooms]: any = await db.query('SELECT * FROM multiplayer_rooms WHERE id = ?', [room_id]);
        const room = rooms[0];
        if (!room) return NextResponse.json({ error: 'Room tidak ditemukan' }, { status: 404 });

        if (room.host_id === decoded.id || room.guest_id === decoded.id) {
            return NextResponse.json({ success: true, message: "Sudah di dalam room" });
        }

        if (room.status !== "waiting") {
            return NextResponse.json({ error: "Room tidak dapat dimasuki (sedang bermain/selesai)" }, { status: 400 });
        }

        if (room.guest_id) {
            return NextResponse.json({ error: "Room sudah penuh" }, { status: 400 });
        }

        await db.query('UPDATE multiplayer_rooms SET guest_id = ?, guest_username = ? WHERE id = ?',
            [decoded.id, decoded.username, room_id]);

        return NextResponse.json({ success: true, message: 'Berhasil bergabung' });
    } catch (err) {
        console.error('Join room API error:', err);
        return NextResponse.json({ error: 'Gagal bergabung ke room' }, { status: 500 });
    }
}
