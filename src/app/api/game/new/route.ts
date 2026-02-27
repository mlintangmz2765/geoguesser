import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';
import countriesData from '@/data/countries.json';
import statesData from '@/data/states.json';
import { readFileSync, existsSync } from 'fs';
import path from 'path';

function pickRandom<T>(arr: T[], count: number): T[] {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
}

function generateRandomNear(center: { lat: number; lng: number }, radiusKm = 10) {
    const r = radiusKm / 111.32;
    const u = Math.random();
    const v = Math.random();
    const w = r * Math.sqrt(u);
    const t = 2 * Math.PI * v;
    const x = w * Math.cos(t);
    const y = w * Math.sin(t);
    const x_adj = x / Math.cos(center.lat * Math.PI / 180);
    return { lat: center.lat + y, lng: center.lng + x_adj };
}

function getCitiesForCountry(iso2: string): any[] {
    const filePath = path.join(process.cwd(), 'public', 'data', 'cities', `${iso2.toUpperCase()}.json`);
    if (!existsSync(filePath)) return [];
    try {
        return JSON.parse(readFileSync(filePath, 'utf8'));
    } catch { return []; }
}

export async function POST(req: Request) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { region_type, region_value, countryIso, stateIso, total_rounds = 5 } = await req.json();
        let selected: { name: string; country: string; lat: number; lng: number }[] = [];
        const roundsToGenerate = parseInt(total_rounds.toString()) || 5;

        if (region_type === 'global') {
            const chosenCountries = pickRandom(countriesData as any[], roundsToGenerate);
            for (const c of chosenCountries) {
                const cities = getCitiesForCountry(c.iso2);
                if (cities.length > 0) {
                    const rc = cities[Math.floor(Math.random() * cities.length)];
                    selected.push({
                        name: rc.name,
                        country: c.name,
                        lat: parseFloat(rc.latitude) || parseFloat(c.latitude),
                        lng: parseFloat(rc.longitude) || parseFloat(c.longitude)
                    });
                } else {
                    selected.push({
                        name: c.name,
                        country: c.name,
                        lat: parseFloat(c.latitude),
                        lng: parseFloat(c.longitude)
                    });
                }
            }
        } else if (region_type === 'continent' || region_type === 'subcontinent') {
            const filterKey = region_type === 'continent' ? 'region' : 'subregion';
            const regionCountries = (countriesData as any[]).filter(c => c[filterKey] === region_value);
            const chosenCountries = pickRandom(regionCountries, roundsToGenerate);
            for (const c of chosenCountries) {
                const cities = getCitiesForCountry(c.iso2);
                if (cities.length > 0) {
                    const rc = cities[Math.floor(Math.random() * cities.length)];
                    selected.push({
                        name: rc.name,
                        country: c.name,
                        lat: parseFloat(rc.latitude) || parseFloat(c.latitude),
                        lng: parseFloat(rc.longitude) || parseFloat(c.longitude)
                    });
                } else {
                    selected.push({
                        name: c.name,
                        country: c.name,
                        lat: parseFloat(c.latitude),
                        lng: parseFloat(c.longitude)
                    });
                }
            }
        } else if (region_type === 'country' && countryIso) {
            const cities = getCitiesForCountry(countryIso);
            const country = (countriesData as any[]).find(c => c.iso2 === countryIso);
            const countryName = country?.name || region_value;
            if (cities.length > 0) {
                const chosenCities = pickRandom(cities, roundsToGenerate);
                for (const c of chosenCities) {
                    selected.push({
                        name: c.name,
                        country: countryName,
                        lat: parseFloat(c.latitude),
                        lng: parseFloat(c.longitude)
                    });
                }
            } else {
                const center = { lat: parseFloat(country?.latitude || '0'), lng: parseFloat(country?.longitude || '0') };
                for (let i = 0; i < roundsToGenerate; i++) {
                    const pt = generateRandomNear(center, 100);
                    selected.push({ name: countryName, country: countryName, lat: pt.lat, lng: pt.lng });
                }
            }
        } else if (region_type === 'province' && countryIso && stateIso) {
            const cities = getCitiesForCountry(countryIso);
            const provinceCities = cities.filter(c => c.state_code === stateIso);
            const state = (statesData as any[]).find(s => s.country_code === countryIso && s.iso2 === stateIso);
            const stateName = state?.name || region_value;
            const country = (countriesData as any[]).find(c => c.iso2 === countryIso);
            const countryName = country?.name || countryIso;

            if (provinceCities.length > 0) {
                const chosenCities = pickRandom(provinceCities, roundsToGenerate);
                for (const c of chosenCities) {
                    selected.push({
                        name: c.name,
                        country: countryName,
                        lat: parseFloat(c.latitude),
                        lng: parseFloat(c.longitude)
                    });
                }
            } else {
                const center = { lat: parseFloat(state?.latitude || '0'), lng: parseFloat(state?.longitude || '0') };
                for (let i = 0; i < roundsToGenerate; i++) {
                    const pt = generateRandomNear(center, 30);
                    selected.push({ name: stateName, country: countryName, lat: pt.lat, lng: pt.lng });
                }
            }
        } else if (region_type === 'city') {
            const cities = countryIso ? getCitiesForCountry(countryIso) : [];
            const city = cities.find((c: any) => c.name === region_value);
            const country = (countriesData as any[]).find(c => c.iso2 === countryIso);
            const countryName = country?.name || countryIso || 'Unknown';
            const center = city
                ? { lat: parseFloat(city.latitude), lng: parseFloat(city.longitude) }
                : { lat: 0, lng: 0 };

            for (let i = 0; i < roundsToGenerate; i++) {
                const pt = generateRandomNear(center, 5);
                selected.push({ name: region_value, country: countryName, lat: pt.lat, lng: pt.lng });
            }
        }

        while (selected.length < roundsToGenerate) {
            const c = (countriesData as any[])[Math.floor(Math.random() * (countriesData as any[]).length)];
            selected.push({
                name: c.name,
                country: c.name,
                lat: parseFloat(c.latitude),
                lng: parseFloat(c.longitude)
            });
        }

        const gameId = uuidv4();
        await db.query(`
      INSERT INTO games (id, user_id, mode, region_type, region_value, locations_json, total_rounds, current_round, status)
      VALUES (?, ?, 'solo', ?, ?, ?, ?, 0, 'active')
    `, [gameId, decoded.id, region_type || 'global', region_value || 'global', JSON.stringify(selected), roundsToGenerate]);

        return NextResponse.json({
            gameId,
            total_rounds: roundsToGenerate,
            current_round: 1,
            location: { lat: selected[0].lat, lng: selected[0].lng }
        });
    } catch (err) {
        console.error('New game error:', err);
        return NextResponse.json({ error: 'Gagal memulai game baru' }, { status: 500 });
    }
}
