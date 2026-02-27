interface ScoreParams {
    maxScore: number;
    decayKm: number;
}

export const REGION_SCORING: Record<string, ScoreParams> = {
    global: { maxScore: 5000, decayKm: 2000 },
    continent: { maxScore: 4000, decayKm: 1000 },
    subcontinent: { maxScore: 3000, decayKm: 500 },
    country: { maxScore: 2500, decayKm: 300 },
    state: { maxScore: 2000, decayKm: 150 },
    city: { maxScore: 1500, decayKm: 50 },
};

export function calculateScore(distanceKm: number, regionType: string = 'global'): number {
    const params = REGION_SCORING[regionType] || REGION_SCORING.global;
    return Math.max(0, Math.round(params.maxScore * Math.exp(-distanceKm / params.decayKm)));
}

export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
