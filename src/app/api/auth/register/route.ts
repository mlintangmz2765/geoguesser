import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function POST(req: Request) {
    try {
        const { username, email, password } = await req.json();

        if (!username || !email || !password) {
            return NextResponse.json({ error: 'Semua field harus diisi' }, { status: 400 });
        }
        if (username.length < 3 || username.length > 20) {
            return NextResponse.json({ error: 'Username harus 3-20 karakter' }, { status: 400 });
        }
        if (password.length < 6) {
            return NextResponse.json({ error: 'Password minimal 6 karakter' }, { status: 400 });
        }

        const [existing]: any = await db.query('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
        if (existing.length > 0) {
            return NextResponse.json({ error: 'Username atau email sudah terdaftar' }, { status: 409 });
        }

        const passwordHash = bcrypt.hashSync(password, 12);
        const [result]: any = await db.query('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)', [username, email, passwordHash]);

        const userId = result.insertId;
        const token = jwt.sign({ id: userId, username }, process.env.JWT_SECRET!, { expiresIn: '7d' });

        return NextResponse.json({ token, user: { id: userId, username, email } }, { status: 201 });
    } catch (err) {
        console.error('Register error:', err);
        return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
    }
}
