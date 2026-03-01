import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import db from '@/lib/db';
import countriesData from '@/data/countries.json';
import statesData from '@/data/states.json';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { checkStreetView } from '@/lib/streetview';
import { getLocationDetailsFromCoords, haversineDistance } from '@/lib/map-utils';
import { GoogleGenerativeAI } from "@google/generative-ai";

const NO_STREETVIEW_COUNTRIES = new Set(['CN', 'KP', 'BY', 'SD', 'SY', 'AF']);

async function generateAICoordinates(regionName: string, regionType: string): Promise<{ lat: number, lng: number } | null> {
    const apiKey = process.env.AI_API_KEY;
    if (!apiKey) return null;

    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({
            model: process.env.AI_MODEL || "gemini-flash-latest",
            generationConfig: {
                temperature: 0.9
            }
        });

        const prompt = `You are a geographic expert API. The user needs a HIGHLY RANDOM but EXTREMELY VALID coordinate pair exactly inside the ${regionType} of "${regionName}". 
CRITICAL RULES:
1. The coordinate must be inside the physical borders of ${regionName}.
2. The coordinate must be placed on a major road, highway, or urban street that is almost 100% guaranteed to have Google Street View coverage.
3. If this is a country, DO NOT just pick the capital city. Pick a random, distinct city or highway segment within it.
Return the coordinate as a JSON object with 'lat' and 'lng' float properties.`;

        const result = await model.generateContent(prompt);
        let text = result.response.text();

        const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        if (jsonMatch) {
            text = jsonMatch[1];
        }

        const json = JSON.parse(text);
        if (json && typeof json.lat === 'number' && typeof json.lng === 'number') {
            return { lat: json.lat, lng: json.lng };
        }
        return null;
    } catch (err) {
        console.error("AI Fallback Error:", err);
        return null;
    }
}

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

        const validateAndAdd = async (loc: any, maxJitter = 500, fallback?: () => Promise<boolean>, bbox?: { minLat: number; minLng: number; maxLat: number; maxLng: number } | null, expectedRegion?: { countryIso?: string; stateIso?: string; city?: string }) => {
            let currentLoc = loc;
            let successFound = false;
            const maxRetries = 30;
            const step = maxJitter / maxRetries;

            const isSparse = expectedRegion?.countryIso ? NO_STREETVIEW_COUNTRIES.has(expectedRegion.countryIso) : false;
            let targetCities: any[] = [];

            if (isSparse) {
                if (expectedRegion?.countryIso && expectedRegion?.stateIso) {
                    targetCities = getCitiesForCountry(expectedRegion.countryIso).filter((city: any) => city.state_name === expectedRegion.stateIso || city.state_code === expectedRegion.stateIso);
                } else if (expectedRegion?.countryIso) {
                    targetCities = getCitiesForCountry(expectedRegion.countryIso);
                }
            }

            for (let i = 0; i < maxRetries; i++) {
                if (isSparse && targetCities.length > 0) {
                    const randomCity = pickRandom(targetCities, 1)[0];
                    const center = { lat: parseFloat(randomCity.latitude), lng: parseFloat(randomCity.longitude) };
                    const jitter = generateRandomNear(center, 5 + i);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                } else if (bbox) {
                    const jitter = generateRandomInBBox(bbox);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                } else {
                    const jitterRadius = (i + 1) * step;
                    const jitter = generateRandomNear({ lat: loc.lat, lng: loc.lng }, jitterRadius);
                    currentLoc = { ...currentLoc, lat: jitter.lat, lng: jitter.lng };
                }

                if (isDuplicate(currentLoc.lat, currentLoc.lng)) continue;
                const searchRadius = isSparse ? 50000 : 1000 + (i * 1500);
                const source = isSparse ? 'default' : 'outdoor';
                const check = await checkStreetView(currentLoc.lat, currentLoc.lng, searchRadius, source);
                if (check.ok) {
                    const finalLat = check.lat || currentLoc.lat;
                    const finalLng = check.lng || currentLoc.lng;
                    if (bbox && !isPointInBBox({ lat: finalLat, lng: finalLng }, bbox)) {
                        continue;
                    }

                    let resolvedName = currentLoc.name;
                    let resolvedCountry = currentLoc.country;

                    const reverseLoc = await getLocationDetailsFromCoords(finalLat, finalLng);
                    if (reverseLoc) {
                        if (expectedRegion) {
                            if (expectedRegion.countryIso && reverseLoc.country !== expectedRegion.countryIso) continue;
                            if (expectedRegion.stateIso && reverseLoc.state !== expectedRegion.stateIso) continue;
                        }
                        resolvedName = reverseLoc.city || reverseLoc.state || reverseLoc.countryLong || currentLoc.name;
                        resolvedCountry = reverseLoc.countryLong || currentLoc.country;
                    } else if (expectedRegion) {
                        continue;
                    }

                    selected.push({
                        ...currentLoc,
                        name: resolvedName,
                        country: resolvedCountry,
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
                const fallbackSuccess = await fallback();
                if (fallbackSuccess) return true;
            }

            const aiTargetRegionName = expectedRegion && expectedRegion.countryIso ? expectedRegion.countryIso : loc.name;
            const aiTargetRegionType = expectedRegion && expectedRegion.stateIso ? 'Province/State' : (expectedRegion && expectedRegion.countryIso ? 'Country' : 'Region');


            for (let aiAttempt = 0; aiAttempt < 3; aiAttempt++) {
                const aiCoord = await generateAICoordinates(aiTargetRegionName, aiTargetRegionType);
                if (aiCoord) {
                    const aiSource = isSparse ? 'default' : 'outdoor';
                    const check = await checkStreetView(aiCoord.lat, aiCoord.lng, 50000, aiSource);
                    if (check.ok) {
                        const finalLat = check.lat || aiCoord.lat;
                        const finalLng = check.lng || aiCoord.lng;

                        if (bbox && !isPointInBBox({ lat: finalLat, lng: finalLng }, bbox)) {
                            continue;
                        }

                        let resolvedName = currentLoc.name;
                        let resolvedCountry = currentLoc.country;

                        const reverseLoc = await getLocationDetailsFromCoords(finalLat, finalLng);
                        if (reverseLoc) {
                            if (expectedRegion) {
                                if (expectedRegion.countryIso && reverseLoc.country !== expectedRegion.countryIso) continue;
                                if (expectedRegion.stateIso && reverseLoc.state !== expectedRegion.stateIso) continue;
                            }
                            resolvedName = reverseLoc.city || reverseLoc.state || reverseLoc.countryLong || currentLoc.name;
                            resolvedCountry = reverseLoc.countryLong || currentLoc.country;
                        } else if (expectedRegion) {
                            continue;
                        }

                        selected.push({
                            ...loc,
                            name: resolvedName,
                            country: resolvedCountry,
                            lat: finalLat,
                            lng: finalLng
                        });
                        return true;
                    }
                }
            }
            return false;
        };

        const countryFallback = async (ciso: string, cname: string) => {

            const country = (countriesData as any[]).find(c => c.iso2 === ciso);
            if (!country) return false;

            const cities = getCitiesForCountry(ciso);
            const pts = cities.map(c => ({ lat: parseFloat(c.latitude), lng: parseFloat(c.longitude) }));
            const bbox = getPointsBBox(pts, 0.5);
            const isSparse = NO_STREETVIEW_COUNTRIES.has(ciso);

            const maxFallbackRetries = 30;

            for (let i = 0; i < maxFallbackRetries; i++) {
                let pt;
                if (isSparse && cities.length > 0) {
                    const rc = cities[Math.floor(Math.random() * cities.length)];
                    const center = { lat: parseFloat(rc.latitude), lng: parseFloat(rc.longitude) };
                    pt = generateRandomNear(center, 5 + i);
                } else if (bbox) {
                    pt = generateRandomInBBox(bbox);
                } else {
                    const center = { lat: parseFloat(country.latitude), lng: parseFloat(country.longitude) };
                    const radius = 100 + (i * 100);
                    pt = generateRandomNear(center, radius);
                }
                const searchRadius = isSparse ? 50000 : 1000 + (i * 2000);
                const source = isSparse ? 'default' : 'outdoor';
                const check = await checkStreetView(pt.lat, pt.lng, searchRadius, source);
                if (check.ok) {
                    const finalLat = check.lat || pt.lat;
                    const finalLng = check.lng || pt.lng;

                    if (bbox && !isPointInBBox({ lat: finalLat, lng: finalLng }, bbox)) {
                        continue;
                    }

                    let resolvedName = cname;
                    let resolvedCountry = cname;

                    const reverseLoc = await getLocationDetailsFromCoords(finalLat, finalLng);
                    if (!reverseLoc || reverseLoc.country !== ciso) {
                        continue;
                    }
                    resolvedName = reverseLoc.city || reverseLoc.state || reverseLoc.countryLong || cname;
                    resolvedCountry = reverseLoc.countryLong || cname;

                    selected.push({
                        name: resolvedName,
                        country: resolvedCountry,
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
                const check = await checkStreetView(rawLoc.lat, rawLoc.lng, 10000, 'outdoor');
                if (check.ok) {
                    const finalLat = check.lat || rawLoc.lat;
                    const finalLng = check.lng || rawLoc.lng;

                    let resolvedName = rawLoc.name;
                    let resolvedCountry = rawLoc.country;

                    const reverseLoc = await getLocationDetailsFromCoords(finalLat, finalLng);
                    if (reverseLoc) {
                        resolvedName = reverseLoc.city || reverseLoc.state || reverseLoc.countryLong || rawLoc.name;
                        resolvedCountry = reverseLoc.countryLong || rawLoc.country;
                    }

                    selected.push({
                        name: resolvedName,
                        country: resolvedCountry,
                        lat: finalLat,
                        lng: finalLng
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
                    const ok = await validateAndAdd(rawLoc, 10000, globalFallback);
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
                        }, 500, () => countryFallback(countryIso, countryName), bbox, { countryIso });
                        if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${countryName}` }, { status: 404 });
                    }
                }
            } else {
                const center = { lat: parseFloat(country?.latitude || '0'), lng: parseFloat(country?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 100);
                    const ok = await validateAndAdd({ name: countryName, country: countryName, lat: pt.lat, lng: pt.lng }, 1000, () => countryFallback(countryIso, countryName), null, { countryIso });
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
                        }, 100, () => countryFallback(countryIso, countryName), bbox, { countryIso, stateIso });
                        if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${stateName}, ${countryName}` }, { status: 404 });
                    }
                }
            } else {
                const center = { lat: parseFloat(state?.latitude || '0'), lng: parseFloat(state?.longitude || '0') };
                while (selected.length < roundsToGenerate) {
                    const pt = generateRandomNear(center, 30);
                    const ok = await validateAndAdd({ name: stateName, country: countryName, lat: pt.lat, lng: pt.lng }, 200, () => countryFallback(countryIso, countryName), null, { countryIso, stateIso });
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
                const ok = await validateAndAdd({ name: region_value, country: countryName, lat: pt.lat, lng: pt.lng }, 50, () => countryFallback(countryIso, countryName), bbox, { countryIso });
                if (!ok) return NextResponse.json({ error: `Gagal menemukan lokasi di ${region_value}` }, { status: 404 });
            }
        }

        let finalDecayKm = 14916; // Default to Global Map Size Constant
        if (region_type === 'continent' || region_type === 'subcontinent') finalDecayKm = 5000;
        else if (region_type === 'country') finalDecayKm = 2000;
        else if (region_type === 'province') finalDecayKm = 500;
        else if (region_type === 'city') finalDecayKm = 50;

        // Dynamically compute absolute diagonal distance if bbox exists
        if (region_type !== 'global') {
            // For country/state/continent, calculate actual Map Constant Size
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
                const provinceCities = cities.filter(c => c.state_code === stateIso);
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

        const gameId = uuidv4();
        await db.query(`
      INSERT INTO games (id, user_id, mode, region_type, region_value, locations_json, total_rounds, current_round, status, time_left, hints_enabled, decay_km)
      VALUES (?, ?, 'solo', ?, ?, ?, ?, 0, 'active', 120, ?, ?)
    `, [gameId, decoded.id, region_type || 'global', region_value || 'global', JSON.stringify(selected), roundsToGenerate, hints_enabled ? 1 : 0, finalDecayKm]);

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
