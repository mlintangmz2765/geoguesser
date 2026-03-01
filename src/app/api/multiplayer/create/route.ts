import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';
import countriesData from '@/data/countries.json';
import statesData from '@/data/states.json';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { checkStreetView } from '@/lib/streetview';
import { haversineDistance } from '@/lib/map-utils';

function getPointsBBox(points: { lat: number, lng: number }[], buffer = 0.5): { minLat: number; minLng: number; maxLat: number; maxLng: number } | null {
    if (points.length === 0) return null;
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;

    let validPoints = 0;
    for (const pt of points) {
        if (pt.lat === 0 && pt.lng === 0) continue;

        validPoints++;
        if (pt.lat < minLat) minLat = pt.lat;
        if (pt.lat > maxLat) maxLat = pt.lat;
        if (pt.lng < minLng) minLng = pt.lng;
        if (pt.lng > maxLng) maxLng = pt.lng;
    }

    if (validPoints === 0) return null;

    return {
        minLat: minLat - buffer,
        maxLat: maxLat + buffer,
        minLng: minLng - buffer,
        maxLng: maxLng + buffer
    };
}

function pickRandom<T>(arr: T[], count: number): T[] {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
}

function getCitiesForCountry(iso2: string): any[] {
    const filePath = path.join(process.cwd(), 'public', 'data', 'cities', `${iso2.toUpperCase()}.json`);
    if (!existsSync(filePath)) return [];
    try {
        return JSON.parse(readFileSync(filePath, 'utf8'));
    } catch { return []; }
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

export async function POST(req: Request) {
    try {
        const authHeader = req.headers.get('authorization');
        if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        const token = authHeader.split(' ')[1];
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);

        const { region_type, region_value, countryIso, stateIso, total_rounds = 5, hints_enabled = true } = await req.json();
        let selected: { name: string; country: string; lat: number; lng: number; countryIso?: string | null }[] = [];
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

        const validateAndAdd = async (loc: any, ciso?: string) => {
            let currentLoc = loc;
            for (let i = 0; i < 15; i++) {
                if (isDuplicate(currentLoc.lat, currentLoc.lng)) {
                    const jitter = generateRandomNear({ lat: currentLoc.lat, lng: currentLoc.lng }, 10);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                    continue;
                }

                const check = await checkStreetView(currentLoc.lat, currentLoc.lng, 1000, 'outdoor', ciso);
                if (check.ok) {
                    selected.push({
                        ...currentLoc,
                        countryIso: ciso || null,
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
            let attempts = 0;
            while (attempts < 20) {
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
                const check = await checkStreetView(rawLoc.lat, rawLoc.lng, 1000 + (attempts * 1000), 'outdoor', c.iso2);
                if (check.ok) {
                    selected.push({
                        ...rawLoc,
                        countryIso: c.iso2,
                        lat: check.lat || rawLoc.lat,
                        lng: check.lng || rawLoc.lng
                    });
                    return;
                }
                attempts++;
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
                    const ok = await validateAndAdd(rawLoc, c.iso2);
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
                    const ok = await validateAndAdd(rawLoc, c.iso2);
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
                        }, countryIso);
                        if (!ok) await globalFallback();
                    }
                }
            } else {
                const center = { lat: parseFloat(country?.latitude || '0'), lng: parseFloat(country?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 100);
                    const ok = await validateAndAdd({ name: countryName, country: countryName, lat: pt.lat, lng: pt.lng }, countryIso);
                    if (!ok) await globalFallback();
                }
            }
        } else if (region_type === 'province' && countryIso && stateIso) {
            const cities = getCitiesForCountry(countryIso);
            const provinceCities = cities.filter((c: any) => c.state_code === stateIso || c.state_name === stateIso);
            const state = (statesData as any[]).find((s: any) => s.country_code === countryIso && (s.iso2 === stateIso || s.name === stateIso));
            const stateName = state?.name || stateIso;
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
                        }, countryIso);
                        if (!ok) await globalFallback();
                    }
                }
            } else {
                const center = { lat: parseFloat(state?.latitude || '0'), lng: parseFloat(state?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 50);
                    const ok = await validateAndAdd({ name: stateName, country: countryName, lat: pt.lat, lng: pt.lng }, countryIso);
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
                const pt = generateRandomNear(center, 10);
                const ok = await validateAndAdd({ name: region_value, country: countryName, lat: pt.lat, lng: pt.lng }, countryIso);
                if (!ok) await globalFallback();
            }
        }

        let finalDecayKm = 14916;
        if (region_type === 'continent' || region_type === 'subcontinent') finalDecayKm = 5000;
        else if (region_type === 'country') finalDecayKm = 2000;
        else if (region_type === 'province') finalDecayKm = 500;
        else if (region_type === 'city') finalDecayKm = 50;

        if (region_type !== 'global') {
            let dynamicBbox = null;
            if (region_type === 'continent' || region_type === 'subcontinent') {
                const filterKey = region_type === 'continent' ? 'region' : 'subregion';
                const regionCountries = (countriesData as any[]).filter(c => c[filterKey] === region_value);
                const regionCities = regionCountries.flatMap(c => getCitiesForCountry(c.iso2));
                dynamicBbox = getPointsBBox(regionCities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) })));
            } else if (region_type === 'country') {
                const cities = getCitiesForCountry(countryIso!);
                dynamicBbox = getPointsBBox(cities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) })));
            } else if (region_type === 'province') {
                const cities = getCitiesForCountry(countryIso!);
                const provinceCities = cities.filter((c: any) => c.state_code === stateIso || c.state_name === stateIso);
                dynamicBbox = getPointsBBox(provinceCities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) })));
            } else if (region_type === 'city') {
                const cities = countryIso ? getCitiesForCountry(countryIso) : [];
                const city = cities.find((c: any) => c.name === region_value);
                if (city) {
                    dynamicBbox = getPointsBBox([{ lat: parseFloat(city.latitude), lng: parseFloat(city.longitude) }], 0.1);
                }
            }

            if (dynamicBbox) {
                const diag = haversineDistance(dynamicBbox.minLat, dynamicBbox.minLng, dynamicBbox.maxLat, dynamicBbox.maxLng);
                if (diag > 0) finalDecayKm = diag;
            }
        }

        const roomId = uuidv4().slice(0, 8).toUpperCase();
        await db.query(`
          INSERT INTO multiplayer_rooms (id, host_id, host_username, region_type, region_value, total_rounds, status, locations_json, hints_enabled, decay_km)
          VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?)
        `, [roomId, decoded.id, decoded.username, region_type || 'global', region_value || 'global', roundsToGenerate, JSON.stringify(selected), hints_enabled ? 1 : 0, finalDecayKm]);

        return NextResponse.json({ room_id: roomId, status: 'waiting' });
    } catch (err) {
        console.error('Create room error:', err);
        return NextResponse.json({ error: 'Gagal membuat room' }, { status: 500 });
    }
}
