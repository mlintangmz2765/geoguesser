import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function GET(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { id: roomId } = await params;
        const [rooms]: any = await db.query('SELECT * FROM multiplayer_rooms WHERE id = ?', [roomId]);
        const room = rooms[0];
        if (!room) return NextResponse.json({ error: 'Room tidak ditemukan' }, { status: 404 });

        if (room.host_id !== decoded.id && room.guest_id !== decoded.id) {
            return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
        }

        const [hostGames]: any = await db.query('SELECT * FROM games WHERE room_id = ? AND user_id = ?', [room.id, room.host_id]);
        const hostGame = hostGames[0];

        let guestGame = null;
        if (room.guest_id) {
            const [guestGames]: any = await db.query('SELECT * FROM games WHERE room_id = ? AND user_id = ?', [room.id, room.guest_id]);
            guestGame = guestGames[0];
        }

        const [hostRounds]: any = hostGame ? await db.query('SELECT * FROM rounds WHERE game_id = ? ORDER BY round_number', [hostGame.id]) : [[]];
        const [guestRounds]: any = guestGame ? await db.query('SELECT * FROM rounds WHERE game_id = ? ORDER BY round_number', [guestGame.id]) : [[]];

        return NextResponse.json({
            room,
            host: { game: hostGame, rounds: hostRounds },
            guest: { game: guestGame, rounds: guestRounds }
        });
    } catch (err) {
        console.error('Room detail error:', err);
        return NextResponse.json({ error: 'Gagal mengambil detail room' }, { status: 500 });
    }
}

export async function DELETE(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { id: roomId } = await params;
        const [rooms]: any = await db.query('SELECT * FROM multiplayer_rooms WHERE id = ?', [roomId]);
        const room = rooms[0];
        if (!room) return NextResponse.json({ error: 'Room tidak ditemukan' }, { status: 404 });

        if (room.host_id !== decoded.id) {
            return NextResponse.json({ error: "Hanya host yang dapat menghapus room" }, { status: 403 });
        }

        const [games]: any = await db.query('SELECT id FROM games WHERE room_id = ?', [roomId]);
        for (const g of games) {
            await db.query('DELETE FROM rounds WHERE game_id = ?', [g.id]);
        }
        await db.query('DELETE FROM games WHERE room_id = ?', [roomId]);
        await db.query('DELETE FROM multiplayer_rooms WHERE id = ?', [roomId]);

        return NextResponse.json({ message: 'Room berhasil dihapus' });
    } catch (err) {
        console.error('Delete room error:', err);
        return NextResponse.json({ error: 'Gagal menghapus room' }, { status: 500 });
    }
}
