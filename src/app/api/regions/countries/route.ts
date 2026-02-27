import { NextResponse } from 'next/server';
import countriesData from '@/data/countries.json';
import regionsData from '@/data/regions.json';
import subregionsData from '@/data/subregions.json';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const regionId = searchParams.get('region_id');
    const subregionId = searchParams.get('subregion_id');

    let filtered = countriesData as any[];

    if (regionId) {
        filtered = filtered.filter(c => c.region_id === parseInt(regionId));
    }
    if (subregionId) {
        filtered = filtered.filter(c => c.subregion_id === parseInt(subregionId));
    }

    return NextResponse.json(filtered);
}
