export function calculateScore(distanceKm: number, decayKm: number, perfectThresholdKm: number, hintUsed: boolean = false): number {
    const MAX_SCORE = 5000;

    
    if (distanceKm <= perfectThresholdKm) {
        return hintUsed ? Math.round(MAX_SCORE * 0.7) : MAX_SCORE;
    }

    
    
    let score = Math.max(0, Math.round(MAX_SCORE * Math.exp(-distanceKm / decayKm)));

    if (hintUsed) {
        score = Math.round(score * 0.7);
    }

    return Math.min(score, MAX_SCORE);
}



export function getFeedbackMessage(score: number, distanceKm: number | null = 0, hintUsed: boolean = false): string {
    if (score === 0) {
        if (distanceKm === 0 || distanceKm === null) return "WAKTU HABIS!";
        return "MELESAT JAUH!";
    }

    const MAX_SCORE = 5000;
    const effectiveMax = hintUsed ? MAX_SCORE * 0.7 : MAX_SCORE;
    const ratio = score / effectiveMax;

    if (score === MAX_SCORE || (hintUsed && score === effectiveMax)) return "SEMPURNA!";
    if (ratio < 0.2) return "COBA LAGI!";
    if (ratio < 0.6) return "BAGUS!";
    if (ratio < 0.9) return "HEBAT!";
    return "LUAR BIASA!";
}
