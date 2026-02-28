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

function generateRandomInBBox(bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number }) {
    const lat = bbox.minLat + Math.random() * (bbox.maxLat - bbox.minLat);
    const lng = bbox.minLng + Math.random() * (bbox.maxLng - bbox.minLng);
    return { lat, lng };
}

function getPointsBBox(points: { lat: number, lng: number }[], buffer = 0.5): { minLat: number; minLng: number; maxLat: number; maxLng: number } | null {
    if (points.length === 0) return null;
    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;

    let validPoints = 0;
    for (const pt of points) {
        if (pt.lat === 0 && pt.lng === 0) continue; // Skip invalid default coordinates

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

function isPointInBBox(pt: { lat: number, lng: number }, bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number }) {
    return pt.lat >= bbox.minLat && pt.lat <= bbox.maxLat && pt.lng >= bbox.minLng && pt.lng <= bbox.maxLng;
}

function getCitiesForCountry(iso2: string): any[] {
    const filePath = path.join(process.cwd(), 'public', 'data', 'cities', `${iso2.toUpperCase()}.json`);
    if (!existsSync(filePath)) return [];
    try {
        return JSON.parse(readFileSync(filePath, 'utf8'));
    } catch { return []; }
}

async function getCountryFromCoords(lat: number, lng: number): Promise<string | null> {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) return null;
    try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}&result_type=country`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.status === "OK" && data.results.length > 0) {
            const countryComponent = data.results[0].address_components.find((c: any) => c.types.includes('country'));
            return countryComponent ? countryComponent.short_name : null; // returns ISO2 like 'CN'
        }
        return null;
    } catch {
        return null;
    }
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

        const validateAndAdd = async (loc: any, maxJitter = 500, fallback?: () => Promise<boolean>, bbox?: { minLat: number; minLng: number; maxLat: number; maxLng: number } | null, expectedCountryIso?: string) => {
            let currentLoc = loc;
            const maxRetries = 30;
            const step = maxJitter / maxRetries;

            for (let i = 0; i < maxRetries; i++) {
                if (isDuplicate(currentLoc.lat, currentLoc.lng)) {
                    let jitter;
                    if (bbox && Math.random() > 0.5) jitter = generateRandomInBBox(bbox);
                    else jitter = generateRandomNear({ lat: currentLoc.lat, lng: currentLoc.lng }, Math.min(10, maxJitter));
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                    continue;
                }

                const check = await checkStreetView(currentLoc.lat, currentLoc.lng);
                if (check.ok) {
                    const finalLat = check.lat || currentLoc.lat;
                    const finalLng = check.lng || currentLoc.lng;

                    // 1. Strict mathematical BBox check
                    if (bbox && !isPointInBBox({ lat: finalLat, lng: finalLng }, bbox)) {
                        continue;
                    }

                    // 2. Strict Geocoding check
                    if (expectedCountryIso) {
                        const reverseIso = await getCountryFromCoords(finalLat, finalLng);
                        if (reverseIso && reverseIso !== expectedCountryIso) {
                            continue; // Skip, it crossed the border physically
                        }
                    }

                    selected.push({
                        ...currentLoc,
                        lat: finalLat,
                        lng: finalLng
                    });
                    return true;
                }

                if (bbox) {
                    const jitter = generateRandomInBBox(bbox);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                } else {
                    const jitterRadius = (i + 1) * step;
                    const jitter = generateRandomNear({ lat: loc.lat, lng: loc.lng }, jitterRadius);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                }
            }

            if (fallback) {
                return await fallback();
            }

            return false;
        };

        const countryFallback = async (ciso: string, cname: string) => {
            const country = (countriesData as any[]).find(c => c.iso2 === ciso);
            if (!country) return false;

            const cities = getCitiesForCountry(ciso);
            const pts = cities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) }));
            const bbox = getPointsBBox(pts, 0.5);

            const maxFallbackRetries = 30;

            for (let i = 0; i < maxFallbackRetries; i++) {
                let pt;
                if (bbox) {
                    pt = generateRandomInBBox(bbox);
                } else {
                    const center = { lat: parseFloat(country.latitude), lng: parseFloat(country.longitude) };
                    const radius = 100 + (i * 100);
                    pt = generateRandomNear(center, radius);
                }

                const check = await checkStreetView(pt.lat, pt.lng);
                if (check.ok) {
                    const finalLat = check.lat || pt.lat;
                    const finalLng = check.lng || pt.lng;

                    // 1. Check mathematical borders
                    if (bbox && !isPointInBBox({ lat: finalLat, lng: finalLng }, bbox)) {
                        continue;
                    }

                    // 2. Strict Geocoding verification (Prevent Nepal/Mongolia leaks for China)
                    const reverseCountryIso = await getCountryFromCoords(finalLat, finalLng);
                    if (reverseCountryIso && reverseCountryIso !== ciso) {
                        continue; // It physically belongs to an adjacent country
                    }

                    selected.push({
                        name: cname,
                        country: cname,
                        lat: finalLat,
                        lng: finalLng
                    });
                    return true;
                }
            }
            return false;
        };

        const globalFallback = async (continent?: string, subcontinent?: string) => {
            let availableCountries = countriesData as any[];
            if (continent) availableCountries = availableCountries.filter(c => c.region === continent);
            else if (subcontinent) availableCountries = availableCountries.filter(c => c.subregion === subcontinent);

            if (availableCountries.length === 0) availableCountries = countriesData as any[];

            let attempts = 0;
            while (attempts < 50) {
                attempts++;
                const c = availableCountries[Math.floor(Math.random() * availableCountries.length)];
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
                    return true;
                }
            }
            return false;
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
                    const ok = await validateAndAdd(rawLoc, 500, globalFallback);
                    if (!ok) return NextResponse.json({ error: 'Gagal menemukan lokasi Street View global' }, { status: 404 });
                }
            }
        } else if (region_type === 'continent' || region_type === 'subcontinent') {
            const filterKey = region_type === 'continent' ? 'region' : 'subregion';
            const regionCountries = (countriesData as any[]).filter(c => c[filterKey] === region_value);

            const regionCities = regionCountries.flatMap(c => getCitiesForCountry(c.iso2));
            const pts = regionCities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) }));
            const bbox = getPointsBBox(pts, 2.0);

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
                    const ok = await validateAndAdd(rawLoc, 1000, () => globalFallback(filterKey === 'region' ? region_value : undefined, filterKey === 'subregion' ? region_value : undefined), bbox);
                    if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${region_value}` }, { status: 404 });
                }
            }
        } else if (region_type === 'country' && countryIso) {
            const cities = getCitiesForCountry(countryIso);
            const country = (countriesData as any[]).find(c => c.iso2 === countryIso);
            const countryName = country?.name || region_value;
            if (cities.length > 0) {
                const pts = cities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) }));
                const bbox = getPointsBBox(pts, 0.5);
                while (selected.length < roundsToGenerate) {
                    const chosenCities = pickRandom(cities, roundsToGenerate - selected.length);
                    for (const c of chosenCities) {
                        if (selected.length >= roundsToGenerate) break;
                        const ok = await validateAndAdd({
                            name: c.name,
                            country: countryName,
                            lat: parseFloat(c.latitude),
                            lng: parseFloat(c.longitude)
                        }, 500, () => countryFallback(countryIso, countryName), bbox, countryIso);
                        if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${countryName}` }, { status: 404 });
                    }
                }
            } else {
                const center = { lat: parseFloat(country?.latitude || '0'), lng: parseFloat(country?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 100);
                    const ok = await validateAndAdd({ name: countryName, country: countryName, lat: pt.lat, lng: pt.lng }, 1000, () => countryFallback(countryIso, countryName), null, countryIso);
                    if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${countryName}` }, { status: 404 });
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
                const pts = provinceCities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) }));
                const bbox = getPointsBBox(pts, 0.2);
                while (selected.length < roundsToGenerate) {
                    const chosenCities = pickRandom(provinceCities, roundsToGenerate - selected.length);
                    for (const c of chosenCities) {
                        if (selected.length >= roundsToGenerate) break;
                        const ok = await validateAndAdd({
                            name: c.name,
                            country: countryName,
                            lat: parseFloat(c.latitude),
                            lng: parseFloat(c.longitude)
                        }, 100, () => countryFallback(countryIso, countryName), bbox, countryIso);
                        if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${stateName}, ${countryName}` }, { status: 404 });
                    }
                }
            } else {
                const center = { lat: parseFloat(state?.latitude || '0'), lng: parseFloat(state?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 30);
                    const ok = await validateAndAdd({ name: stateName, country: countryName, lat: pt.lat, lng: pt.lng }, 200, () => countryFallback(countryIso, countryName), null, countryIso);
                    if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${stateName}, ${countryName}` }, { status: 404 });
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

            const bbox = getPointsBBox([center], 0.1);

            while (selected.length < roundsToGenerate) {
                const pt = generateRandomNear(center, 5);
                const ok = await validateAndAdd({ name: region_value, country: countryName, lat: pt.lat, lng: pt.lng }, 50, () => countryFallback(countryIso, countryName), bbox, countryIso);
                if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${region_value}` }, { status: 404 });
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
