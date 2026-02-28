import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { lat, lng, name } = await req.json();
        const { id: gameId } = await params;

        const [games]: any = await db.query('SELECT * FROM games WHERE id = ? AND user_id = ?', [gameId, decoded.id]);
        const game = games[0];

        if (!game) return NextResponse.json({ error: 'Game tidak ditemukan' }, { status: 404 });
        if (game.status !== 'active') return NextResponse.json({ error: 'Game sudah selesai' }, { status: 400 });

        const locs = JSON.parse(game.locations_json);
        const roundIndex = game.current_round;

        if (roundIndex >= locs.length) return NextResponse.json({ error: 'Invalid round' }, { status: 400 });

        // Update the location for this round
        locs[roundIndex] = {
            ...locs[roundIndex],
            lat,
            lng,
            name: name || locs[roundIndex].name || `Relocated Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
            country: locs[roundIndex].country || 'Unknown'
        };

        await db.query('UPDATE games SET locations_json = ? WHERE id = ?', [JSON.stringify(locs), gameId]);

        return NextResponse.json({ message: 'Location updated successsfully', new_location: locs[roundIndex] });
    } catch (err) {
        console.error('Relocate error:', err);
        return NextResponse.json({ error: 'Gagal memperbarui lokasi' }, { status: 500 });
    }
}
