import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';
import { calculateScore } from '@/lib/scoring';
import { haversineDistance } from '@/lib/map-utils';

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { guess_lat, guess_lng, hint_used } = await req.json();
        const { id: gameId } = await params;

        const [games]: any = await db.query('SELECT * FROM games WHERE id = ? AND user_id = ?', [gameId, decoded.id]);
        const game = games[0];

        if (!game) return NextResponse.json({ error: 'Game tidak ditemukan' }, { status: 404 });
        if (game.status !== 'active') return NextResponse.json({ error: 'Game sudah selesai' }, { status: 400 });

        const locs = JSON.parse(game.locations_json);
        const roundIndex = game.current_round;
        if (roundIndex >= locs.length) return NextResponse.json({ error: 'Semua ronde sudah selesai' }, { status: 400 });

        const actual = locs[roundIndex];
        const isInvalidGuess = guess_lat === null || guess_lng === null || isNaN(parseFloat(guess_lat)) || isNaN(parseFloat(guess_lng));

        let distance = 0;
        let score = 0;

        if (!isInvalidGuess) {
            distance = haversineDistance(guess_lat, guess_lng, actual.lat, actual.lng);

            const decayKm = game.decay_km ? parseFloat(game.decay_km) : 14916;
            let perfectThresholdKm = 0.025;
            if (decayKm >= 14000) perfectThresholdKm = 0.15;
            else if (decayKm >= 5000) perfectThresholdKm = 0.1;
            else if (decayKm >= 2000) perfectThresholdKm = 0.05;
            else if (decayKm >= 500) perfectThresholdKm = 0.03;

            score = calculateScore(distance, decayKm, perfectThresholdKm, hint_used);
        }

        await db.query(`
      INSERT INTO rounds (game_id, round_number, location_name, guess_lat, guess_lng, actual_lat, actual_lng, distance_km, score)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [game.id, roundIndex + 1, actual.name || actual.country, guess_lat, guess_lng, actual.lat, actual.lng, Math.round(distance * 100) / 100, score]);

        const newRound = roundIndex + 1;
        const newTotalScore = game.total_score + score;
        const isFinished = newRound >= game.total_rounds;

        await db.query('UPDATE games SET current_round = ?, total_score = ?, status = ?, time_left = 120 WHERE id = ?',
            [newRound, newTotalScore, isFinished ? 'finished' : 'active', game.id]);

        const response: any = {
            round: roundIndex + 1,
            actual: { lat: actual.lat, lng: actual.lng, name: actual.name, country: actual.country },
            guess: { lat: guess_lat, lng: guess_lng },
            distance_km: Math.round(distance * 100) / 100,
            score,
            total_score: newTotalScore,
            is_finished: isFinished
        };

        if (!isFinished) {
            const nextLoc = locs[newRound];
            response.next_location = { lat: nextLoc.lat, lng: nextLoc.lng };
        }

        return NextResponse.json(response);
    } catch (err) {
        console.error('Guess error:', err);
        return NextResponse.json({ error: 'Gagal memproses tebakan' }, { status: 500 });
    }
}
