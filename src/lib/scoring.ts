export function calculateScore(distance: number, decayKm: number, perfectThresholdKm: number = 0.025, isHintUsed: boolean = false): number {
    if (distance <= perfectThresholdKm) return isHintUsed ? 3500 : 5000;

    const score = 5000 * Math.exp(-10 * (distance / (decayKm || 14916)));
    const finalScore = isHintUsed ? score * 0.7 : score;

    return Math.max(0, Math.round(finalScore));
}

export function getFeedbackMessage(score: number, maxScore: number, isHintUsed: boolean): { message: string, color: string } {
    const percentage = (score / maxScore) * 100;

    let baseFeedback;
    if (percentage >= 99.9) {
        baseFeedback = { message: "Sangat Tepat!", color: "text-green-400" };
    } else if (percentage >= 95) {
        baseFeedback = { message: "Hampir Tepat!", color: "text-green-400" };
    } else if (percentage >= 80) {
        baseFeedback = { message: "Sangat Dekat!", color: "text-blue-400" };
    } else if (percentage >= 50) {
        baseFeedback = { message: "Lumayan.", color: "text-yellow-400" };
    } else if (percentage >= 20) {
        baseFeedback = { message: "Kurang Tepat.", color: "text-orange-400" };
    } else {
        baseFeedback = { message: "Jauh Sekali.", color: "text-red-400" };
    }

    if (isHintUsed) {
        return {
            ...baseFeedback,
            message: `${baseFeedback.message} (AI -30%)`
        };
    }

    return baseFeedback;
}
