import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';
import countriesData from '@/data/countries.json';
import statesData from '@/data/states.json';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { checkStreetView } from '@/lib/streetview';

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

        const { region_type, region_value, countryIso, stateIso, total_rounds = 5, hints_enabled = true } = await req.json();
        let selected: { name: string; country: string; lat: number; lng: number }[] = [];
        const roundsToGenerate = parseInt(total_rounds.toString()) || 5;

        const [rows]: any = await db.query(
            `SELECT actual_lat, actual_lng FROM rounds r JOIN games g ON r.game_id = g.id WHERE g.user_id = ? ORDER BY r.created_at DESC LIMIT 100`,
            [decoded.id]
        );
        const history = (rows as any[]).map(h => `${h.actual_lat.toFixed(4)},${h.actual_lng.toFixed(4)}`);

        const isDuplicate = (lat: number, lng: number) => {
            const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
            return history.includes(key);
        };

        const validateAndAdd = async (loc: any) => {
            let currentLoc = loc;
            for (let i = 0; i < 15; i++) {
                if (isDuplicate(currentLoc.lat, currentLoc.lng)) {
                    const jitter = generateRandomNear({ lat: currentLoc.lat, lng: currentLoc.lng }, 10);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                    continue;
                }

                const check = await checkStreetView(currentLoc.lat, currentLoc.lng);
                if (check.ok) {
                    selected.push({
                        ...currentLoc,
                        lat: check.lat || currentLoc.lat,
                        lng: check.lng || currentLoc.lng
                    });
                    return true;
                }

                const jitterRadius = 20 + (i * 10);
                const jitter = generateRandomNear({ lat: currentLoc.lat, lng: currentLoc.lng }, jitterRadius);
                currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
            }
            return false;
        };

        const globalFallback = async () => {
            const fallbackCountries = countriesData as any[];
            while (true) {
                const c = fallbackCountries[Math.floor(Math.random() * fallbackCountries.length)];
                const cities = getCitiesForCountry(c.iso2);
                let rawLoc;
                if (cities.length > 0) {
                    const rc = cities[Math.floor(Math.random() * cities.length)];
                    rawLoc = {
                        name: rc.name,
                        country: c.name,
                        lat: parseFloat(rc.latitude),
                        lng: parseFloat(rc.longitude)
                    };
                } else {
                    rawLoc = {
                        name: c.name,
                        country: c.name,
                        lat: parseFloat(c.latitude),
                        lng: parseFloat(c.longitude)
                    };
                }
                const check = await checkStreetView(rawLoc.lat, rawLoc.lng);
                if (check.ok) {
                    selected.push({
                        ...rawLoc,
                        lat: check.lat || rawLoc.lat,
                        lng: check.lng || rawLoc.lng
                    });
                    return;
                }
            }
        };

        if (region_type === 'global') {
            while (selected.length < roundsToGenerate) {
                const chosenCountries = pickRandom(countriesData as any[], roundsToGenerate - selected.length);
                for (const c of chosenCountries) {
                    if (selected.length >= roundsToGenerate) break;
                    const cities = getCitiesForCountry(c.iso2);
                    let rawLoc;
                    if (cities.length > 0) {
                        const rc = cities[Math.floor(Math.random() * cities.length)];
                        rawLoc = {
                            name: rc.name,
                            country: c.name,
                            lat: parseFloat(rc.latitude) || parseFloat(c.latitude),
                            lng: parseFloat(rc.longitude) || parseFloat(c.longitude)
                        };
                    } else {
                        rawLoc = {
                            name: c.name,
                            country: c.name,
                            lat: parseFloat(c.latitude),
                            lng: parseFloat(c.longitude)
                        };
                    }
                    const ok = await validateAndAdd(rawLoc);
                    if (!ok) await globalFallback();
                }
            }
        } else if (region_type === 'continent' || region_type === 'subcontinent') {
            const filterKey = region_type === 'continent' ? 'region' : 'subregion';
            const regionCountries = (countriesData as any[]).filter(c => c[filterKey] === region_value);
            while (selected.length < roundsToGenerate) {
                const chosenCountries = pickRandom(regionCountries, roundsToGenerate - selected.length);
                for (const c of chosenCountries) {
                    if (selected.length >= roundsToGenerate) break;
                    const cities = getCitiesForCountry(c.iso2);
                    let rawLoc;
                    if (cities.length > 0) {
                        const rc = cities[Math.floor(Math.random() * cities.length)];
                        rawLoc = {
                            name: rc.name,
                            country: c.name,
                            lat: parseFloat(rc.latitude) || parseFloat(c.latitude),
                            lng: parseFloat(rc.longitude) || parseFloat(c.longitude)
                        };
                    } else {
                        rawLoc = {
                            name: c.name,
                            country: c.name,
                            lat: parseFloat(c.latitude),
                            lng: parseFloat(c.longitude)
                        };
                    }
                    const ok = await validateAndAdd(rawLoc);
                    if (!ok) await globalFallback();
                }
            }
        } else if (region_type === 'country' && countryIso) {
            const cities = getCitiesForCountry(countryIso);
            const country = (countriesData as any[]).find(c => c.iso2 === countryIso);
            const countryName = country?.name || region_value;
            if (cities.length > 0) {
                while (selected.length < roundsToGenerate) {
                    const chosenCities = pickRandom(cities, roundsToGenerate - selected.length);
                    for (const c of chosenCities) {
                        if (selected.length >= roundsToGenerate) break;
                        const ok = await validateAndAdd({
                            name: c.name,
                            country: countryName,
                            lat: parseFloat(c.latitude),
                            lng: parseFloat(c.longitude)
                        });
                        if (!ok) await globalFallback();
                    }
                }
            } else {
                const center = { lat: parseFloat(country?.latitude || '0'), lng: parseFloat(country?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 100);
                    const ok = await validateAndAdd({ name: countryName, country: countryName, lat: pt.lat, lng: pt.lng });
                    if (!ok) await globalFallback();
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
                while (selected.length < roundsToGenerate) {
                    const chosenCities = pickRandom(provinceCities, roundsToGenerate - selected.length);
                    for (const c of chosenCities) {
                        if (selected.length >= roundsToGenerate) break;
                        const ok = await validateAndAdd({
                            name: c.name,
                            country: countryName,
                            lat: parseFloat(c.latitude),
                            lng: parseFloat(c.longitude)
                        });
                        if (!ok) await globalFallback();
                    }
                }
            } else {
                const center = { lat: parseFloat(state?.latitude || '0'), lng: parseFloat(state?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 30);
                    const ok = await validateAndAdd({ name: stateName, country: countryName, lat: pt.lat, lng: pt.lng });
                    if (!ok) await globalFallback();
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

            while (selected.length < roundsToGenerate) {
                const pt = generateRandomNear(center, 5);
                const ok = await validateAndAdd({ name: region_value, country: countryName, lat: pt.lat, lng: pt.lng });
                if (!ok) await globalFallback();
            }
        }

        const gameId = uuidv4();
        await db.query(`
      INSERT INTO games (id, user_id, mode, region_type, region_value, locations_json, total_rounds, current_round, status, time_left, hints_enabled)
      VALUES (?, ?, 'solo', ?, ?, ?, ?, 0, 'active', 120, ?)
    `, [gameId, decoded.id, region_type || 'global', region_value || 'global', JSON.stringify(selected), roundsToGenerate, hints_enabled ? 1 : 0]);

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
