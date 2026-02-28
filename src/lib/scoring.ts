interface ScoreParams {
    maxScore: number;
    decayKm: number;
}

export const REGION_SCORING: Record<string, ScoreParams> = {
    global: { maxScore: 5000, decayKm: 2000 },
    continent: { maxScore: 3500, decayKm: 800 },
    subcontinent: { maxScore: 2500, decayKm: 400 },
    country: { maxScore: 1500, decayKm: 200 },
    province: { maxScore: 1000, decayKm: 100 },
    city: { maxScore: 500, decayKm: 25 },
};

export function calculateScore(distanceKm: number, regionType: string = 'global', hintUsed: boolean = false): number {
    const params = REGION_SCORING[regionType] || REGION_SCORING.global;
    let score = Math.max(0, Math.round(params.maxScore * Math.exp(-distanceKm / params.decayKm)));

    if (hintUsed) {
        score = Math.round(score * 0.7); // 30% penalty
    }

    return score;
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

export function getFeedbackMessage(score: number, regionType: string = 'global', hintUsed: boolean = false, distanceKm: number | null = 0): string {
    if (score === 0) {
        if (distanceKm === 0 || distanceKm === null) return "WAKTU HABIS!";
        return "MELESAT JAUH!";
    }

    const params = REGION_SCORING[regionType] || REGION_SCORING.global;
    const effectiveMax = hintUsed ? params.maxScore * 0.7 : params.maxScore;
    const ratio = score / effectiveMax;

    if (ratio < 0.2) return "COBA LAGI!";
    if (ratio < 0.6) return "BAGUS!";
    if (ratio < 0.9) return "HEBAT!";
    return "LUAR BIASA!";
}
