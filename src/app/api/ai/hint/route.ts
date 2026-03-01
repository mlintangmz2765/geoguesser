import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import db from "@/lib/db";
import { getLocationDetailsFromCoords } from "@/lib/map-utils";

const AI_PROVIDER = process.env.AI_PROVIDER || "";
const AI_MODEL = process.env.AI_MODEL || "";
const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_BASE_URL = process.env.AI_BASE_URL || "";

export async function POST(req: Request) {
    try {
        const { location, roomId, region } = await req.json();

        if (!AI_PROVIDER) {
            throw new Error("AI_PROVIDER tidak terkonfigurasi di .env");
        }

        if (roomId) {
            const [rooms]: any = await db.query("SELECT current_hint FROM multiplayer_rooms WHERE id = ?", [roomId]);
            if (rooms[0]?.current_hint) {
                return NextResponse.json({ hint: rooms[0].current_hint });
            }
        }

        let actualLocationName = location.name || "Unknown City";
        let actualCountryName = location.country || "Unknown Country";

        if (location.lat && location.lng) {
            const reverseLoc = await getLocationDetailsFromCoords(location.lat, location.lng);
            if (reverseLoc) {
                actualLocationName = reverseLoc.city || reverseLoc.state || reverseLoc.countryLong || actualLocationName;
                actualCountryName = reverseLoc.countryLong || actualCountryName;
            }
        }

        const prompt = `
            Persona: GeoGuessr Game Guide.
            Players choose to play in region: ${region ? `${region.value} (${region.type})` : "Global"}.
            Location: ${actualLocationName}, ${actualCountryName}.
            Coord: ${location.lat}, ${location.lng}.

            Task: Provide a short, cryptic, playful, helpful, and cheeky hint to help players identify the location (NO names, NO country names, NO city names).
            Don't give general information about the region players choose because they already know they are playing there.
            Max 3 sentences. Bahasa Indonesia.
        `;

        let hintText = "";

        if (AI_PROVIDER === "google") {
            try {
                const genAI = new GoogleGenerativeAI(AI_API_KEY);
                const model = genAI.getGenerativeModel({ model: AI_MODEL });
                const result = await model.generateContent(prompt);
                const response = await result.response;
                hintText = response.text();
            } catch (geminiError: any) {
                throw new Error(`Gemini Error: ${geminiError.message || geminiError}`);
            }
        } else {
            try {
                const baseUrl = AI_PROVIDER === "openai" ? "https://api.openai.com/v1" : AI_BASE_URL;
                const res = await fetch(`${baseUrl}/chat/completions`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${AI_API_KEY}`
                    },
                    body: JSON.stringify({
                        model: AI_MODEL,
                        messages: [
                            { role: "system", content: "You are a helpful GeoGuessr guide." },
                            { role: "user", content: prompt }
                        ],
                        max_tokens: 150,
                        temperature: 0.7
                    })
                });

                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.error?.message || `Provider Error ${res.status}`);
                }

                const data = await res.json();
                hintText = data.choices[0]?.message?.content || "";
            } catch (providerError: any) {
                throw new Error(`Provider Error: ${providerError.message || providerError}`);
            }
        }

        if (roomId && hintText) {
            await db.query("UPDATE multiplayer_rooms SET current_hint = ? WHERE id = ?", [hintText, roomId]);
        }

        return NextResponse.json({ hint: hintText });
    } catch (error: any) {
        return NextResponse.json({
            error: "Gagal mendapatkan petunjuk.",
            details: error.message || String(error)
        }, { status: 500 });
    }
}
