import { NextResponse } from 'next/server';
import { readFileSync, existsSync } from 'fs';
import path from 'path';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ ciso: string }> }
) {
    const { ciso } = await params;
    const filePath = path.join(process.cwd(), 'public', 'data', 'cities', `${ciso.toUpperCase()}.json`);

    if (!existsSync(filePath)) {
        return NextResponse.json([]);
    }

    try {
        const data = JSON.parse(readFileSync(filePath, 'utf8'));
        return NextResponse.json(data);
    } catch {
        return NextResponse.json([]);
    }
}
