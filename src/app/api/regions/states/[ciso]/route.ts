import { NextResponse } from 'next/server';
import statesData from '@/data/states.json';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ ciso: string }> }
) {
    const { ciso } = await params;
    const filtered = (statesData as any[]).filter(
        s => s.country_code === ciso.toUpperCase()
    );
    return NextResponse.json(filtered);
}
