import { NextResponse } from 'next/server';
import db from '@/lib/db';

export async function POST(
    req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { timeLeft } = await req.json();
        const { id: gameId } = await params;

        await db.query('UPDATE games SET time_left = ? WHERE id = ?', [timeLeft, gameId]);

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Pause game error:', err);
        return NextResponse.json({ error: 'Gagal update timer' }, { status: 500 });
    }
}
