import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';

export async function POST(req: Request) {
    try {
        const { login, password } = await req.json();

        if (!login || !password) {
            return NextResponse.json({ error: 'Semua field harus diisi' }, { status: 400 });
        }

        const [users]: any = await db.query('SELECT * FROM users WHERE username = ? OR email = ?', [login, login]);
        const user = users[0];

        if (!user) {
            return NextResponse.json({ error: 'Username/email atau password salah' }, { status: 401 });
        }

        const valid = bcrypt.compareSync(password, user.password_hash);
        if (!valid) {
            return NextResponse.json({ error: 'Username/email atau password salah' }, { status: 401 });
        }

        const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET!, { expiresIn: '7d' });

        return NextResponse.json({ token, user: { id: user.id, username: user.username, email: user.email } });
    } catch (err) {
        console.error('Login error:', err);
        return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
    }
}
