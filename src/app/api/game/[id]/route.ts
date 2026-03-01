import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';
import { getLocationDetailsFromCoords } from '@/lib/map-utils';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = request.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { id: gameId } = await params;
        const [games]: any = await db.query('SELECT * FROM games WHERE id = ?', [gameId]);
        const game = games[0];
        if (!game) return NextResponse.json({ error: 'Game tidak ditemukan' }, { status: 404 });


        if (game.user_id !== decoded.id) {
            if (game.room_id) {
                const [rooms]: any = await db.query('SELECT host_id, guest_id FROM multiplayer_rooms WHERE id = ?', [game.room_id]);
                if (rooms[0]) {
                    if (rooms[0].host_id !== decoded.id && rooms[0].guest_id !== decoded.id) {
                        return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
                    }
                } else {
                    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
                }
            } else {
                return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
            }
        }

        const [rounds]: any = await db.query('SELECT * FROM rounds WHERE game_id = ? ORDER BY round_number', [gameId]);

        const gameData = {
            ...game,
            locations: JSON.parse(game.locations_json)
        };
        delete gameData.locations_json;

        let roomData = null;
        let opponentData = null;

        if ((game.mode === 'multiplayer' || game.mode === 'multi') && game.room_id) {
            const [rooms]: any = await db.query('SELECT * FROM multiplayer_rooms WHERE id = ?', [game.room_id]);
            if (rooms[0]) {
                roomData = rooms[0];
                const opponentId = rooms[0].host_id === game.user_id ? rooms[0].guest_id : rooms[0].host_id;
                if (opponentId) {
                    const [oppGames]: any = await db.query('SELECT id, total_score FROM games WHERE room_id = ? AND user_id = ?', [game.room_id, opponentId]);
                    if (oppGames[0]) {
                        const [oppRounds]: any = await db.query('SELECT * FROM rounds WHERE game_id = ? ORDER BY round_number', [oppGames[0].id]);
                        opponentData = {
                            username: rooms[0].host_id === opponentId ? rooms[0].host_username : rooms[0].guest_username,
                            total_score: oppGames[0].total_score,
                            rounds: oppRounds
                        };
                    }
                }
            }
        }

        return NextResponse.json({
            game: gameData,
            rounds,
            room: roomData,
            opponent: opponentData,
            timeLeft: game.time_left
        });
    } catch (err) {
        console.error('Get game error:', err);
        return NextResponse.json({ error: 'Gagal mengambil data game' }, { status: 500 });
    }
}

export async function PATCH(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { timeLeft, currentHint, hintUsed, location } = await req.json();
        const { id: gameId } = await params;

        if (timeLeft !== undefined) {
            await db.query('UPDATE games SET time_left = ? WHERE id = ? AND user_id = ?', [timeLeft, gameId, decoded.id]);
        }
        if (currentHint !== undefined) {
            await db.query('UPDATE games SET current_hint = ? WHERE id = ? AND user_id = ?', [currentHint, gameId, decoded.id]);
        }
        if (hintUsed !== undefined) {
            await db.query('UPDATE games SET hint_used = ? WHERE id = ? AND user_id = ?', [hintUsed ? 1 : 0, gameId, decoded.id]);
        }
        if (location !== undefined) {
            const [games]: any = await db.query('SELECT locations_json, current_round FROM games WHERE id = ? AND user_id = ?', [gameId, decoded.id]);
            if (games[0]) {
                const currentRound = games[0].current_round;
                const locs = JSON.parse(games[0].locations_json);
                if (locs[currentRound]) {
                    const details = await getLocationDetailsFromCoords(location.lat, location.lng);
                    locs[currentRound] = {
                        ...locs[currentRound],
                        lat: location.lat,
                        lng: location.lng,
                        name: details?.city || details?.state || details?.country || locs[currentRound].name,
                        country: details?.countryLong || details?.country || locs[currentRound].country,
                        countryIso: details?.country || locs[currentRound].countryIso
                    };
                    await db.query('UPDATE games SET locations_json = ? WHERE id = ? AND user_id = ?', [JSON.stringify(locs), gameId, decoded.id]);
                }
            }
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Patch game error:', err);
        return NextResponse.json({ error: 'Gagal update timer' }, { status: 500 });
    }
}

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = request.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { id: gameId } = await params;

        const [games]: any = await db.query('SELECT * FROM games WHERE id = ? AND user_id = ?', [gameId, decoded.id]);
        if (games.length === 0) return NextResponse.json({ error: 'Game tidak ditemukan atau bukan milik Anda' }, { status: 404 });


        await db.query('UPDATE games SET is_deleted = 1 WHERE id = ?', [gameId]);

        return NextResponse.json({ message: 'Game berhasil dihapus dari riwayat' });
    } catch (err) {
        console.error('Delete game error:', err);
        return NextResponse.json({ error: 'Gagal menghapus game' }, { status: 500 });
    }
}

