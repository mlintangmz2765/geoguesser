import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";

const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_MODEL = process.env.AI_MODEL || "gemini-1.5-flash"; // Use an appropriate vision model
const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

export async function POST(req: Request) {
    try {
        const { lat, lng } = await req.json();

        if (!lat || !lng) {
            return NextResponse.json({ error: "Missing coordinates" }, { status: 400 });
        }

        if (!AI_API_KEY || !GOOGLE_MAPS_API_KEY) {
            console.error("Missing API Keys for AI Bot.");
            // Fallback to random nearby guess if APIs not configured
            return NextResponse.json({
                lat: lat + (Math.random() - 0.5) * 2,
                lng: lng + (Math.random() - 0.5) * 2
            });
        }

        // Fetch 4 Street View images (N, E, S, W)
        const headings = [0, 90, 180, 270];
        const base64Images = await Promise.all(headings.map(async (heading) => {
            const url = `https://maps.googleapis.com/maps/api/streetview?size=600x400&location=${lat},${lng}&heading=${heading}&pitch=0&fov=90&key=${GOOGLE_MAPS_API_KEY}`;
            const res = await fetch(url);
            if (!res.ok) return null;
            const buffer = await res.arrayBuffer();
            return Buffer.from(buffer).toString("base64");
        }));

        const validImages = base64Images.filter(img => img !== null) as string[];

        if (validImages.length === 0) {
            return NextResponse.json({
                lat: lat + (Math.random() - 0.5) * 2,
                lng: lng + (Math.random() - 0.5) * 2
            });
        }

        const genAI = new GoogleGenerativeAI(AI_API_KEY);
        const model = genAI.getGenerativeModel({ model: AI_MODEL });

        const imageParts = validImages.map(base64 => ({
            inlineData: {
                data: base64,
                mimeType: "image/jpeg"
            }
        }));

        const prompt = `
            You are playing GeoGuessr. You are an expert geography player. 
            Below are 4 Street View images taken from the exact same location looking North, East, South, and West.
            Analyze the vegetation, road markings, architecture, language, climate, sun position, and terrain in the images.
            Determine the most likely coordinates (latitude and longitude) of this location on Earth.
            Return ONLY a JSON object with your final guessed coordinates.
            Example format: {"lat": -6.200000, "lng": 106.816666}
            Do not include any markdown, explanations, or other text.
        `;

        const result = await model.generateContent([prompt, ...imageParts]);
        const responseText = result.response.text();

        // Extract JSON from response (handling potential markdown blocks or extra text)
        const jsonMatch = responseText.match(/\{[\s\S]*?\}/);
        if (jsonMatch) {
            const aiGuess = JSON.parse(jsonMatch[0]);
            if (typeof aiGuess.lat === 'number' && typeof aiGuess.lng === 'number') {
                return NextResponse.json(aiGuess);
            }
        }

        throw new Error("Invalid format returned by AI.");

    } catch (error: any) {
        console.error("AI Guess Error:", error);
        // Fallback guess on error
        return NextResponse.json({
            lat: 0 + (Math.random() - 0.5) * 10,
            lng: 0 + (Math.random() - 0.5) * 10
        });
    }
}
