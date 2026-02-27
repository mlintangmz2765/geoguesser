import { NextResponse } from 'next/server';
import subregionsData from '@/data/subregions.json';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const regionId = searchParams.get('region_id');

    let filtered = subregionsData as any[];

    if (regionId) {
        filtered = filtered.filter(s => s.region_id === parseInt(regionId));
    }

    return NextResponse.json(filtered);
}
