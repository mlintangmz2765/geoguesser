import { NextResponse } from 'next/server';
import { readFileSync, existsSync } from 'fs';
import path from 'path';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ ciso: string; siso: string }> }
) {
    const { ciso, siso } = await params;
    const filePath = path.join(process.cwd(), 'public', 'data', 'cities', `${ciso.toUpperCase()}.json`);

    if (!existsSync(filePath)) {
        return NextResponse.json([]);
    }

    try {
        const allCities = JSON.parse(readFileSync(filePath, 'utf8'));
        const filtered = allCities.filter(
            (c: any) => c.state_code === siso.toUpperCase()
        );
        return NextResponse.json(filtered);
    } catch {
        return NextResponse.json([]);
    }
}
