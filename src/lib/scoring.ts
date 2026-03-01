export function calculateScore(distance: number, decayKm: number): number {
    if (distance <= 0) return 5000;
    const score = 5000 * Math.exp(-10 * (distance / (decayKm || 14916)));
    return Math.max(0, Math.round(score));
}

export function getFeedbackMessage(score: number, maxScore: number, isHintUsed: boolean): { message: string, color: string } {
    const percentage = (score / maxScore) * 100;

    let baseFeedback;
    if (percentage >= 99.9) {
        baseFeedback = { message: "Luar Biasa! Lokasi yang sangat tepat.", color: "text-green-400" };
    } else if (percentage >= 95) {
        baseFeedback = { message: "Bagus Sekali! Anda hampir menemukannya.", color: "text-green-400" };
    } else if (percentage >= 80) {
        baseFeedback = { message: "Kerja Bagus! Anda sangat dekat.", color: "text-blue-400" };
    } else if (percentage >= 50) {
        baseFeedback = { message: "Lumayan. Anda berada di daerah yang benar.", color: "text-yellow-400" };
    } else if (percentage >= 20) {
        baseFeedback = { message: "Kurang Tepat. Anda berada di negara/wilayah yang benar.", color: "text-orange-400" };
    } else {
        baseFeedback = { message: "Jauh Sekali. Teruslah mencoba!", color: "text-red-400" };
    }

    if (isHintUsed) {
        return {
            ...baseFeedback,
            message: `${baseFeedback.message} (Termasuk Penalti AI 30%)`
        };
    }

    return baseFeedback;
}
