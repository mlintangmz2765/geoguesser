import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";
import db from "@/lib/db";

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
                console.log("Returning cached room hint for:", roomId);
                return NextResponse.json({ hint: rooms[0].current_hint });
            }
        }

        console.log(`Fetching hint using provider: ${AI_PROVIDER}, model: ${AI_MODEL}`);
        const prompt = `
            Persona: GeoGuessr Game Guide.
            Players choose to play in region: ${region ? `${region.value} (${region.type})` : "Global"}.
            Coord: ${location.lat}, ${location.lng}.

            Task: Provide a short, cryptic, playful, helpful, and cheeky hint to help player identify the location (NO names, NO country names, NO city names).
            Max 3 sentences. Bahasa Indonesia.
        `;

        let hintText = "";

        if (AI_PROVIDER === "google") {
            try {
                console.log("Initiating Gemini with model:", AI_MODEL);
                const genAI = new GoogleGenerativeAI(AI_API_KEY);
                const model = genAI.getGenerativeModel({ model: AI_MODEL });
                const result = await model.generateContent(prompt);
                const response = await result.response;
                hintText = response.text();
                console.log("Gemini Success:", hintText);
            } catch (geminiError: any) {
                console.error("Gemini-Specific Error:", geminiError);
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
                    console.error("OpenAI-Compatible Provider Error Content:", err);
                    throw new Error(err.error?.message || `Provider Error ${res.status}`);
                }

                const data = await res.json();
                hintText = data.choices[0]?.message?.content || "";
                console.log("Provider Success:", hintText);
            } catch (providerError: any) {
                console.error("Provider-Specific Error:", providerError);
                throw new Error(`Provider Error: ${providerError.message || providerError}`);
            }
        }

        console.log("Generated hint:", hintText);

        if (roomId && hintText) {
            await db.query("UPDATE multiplayer_rooms SET current_hint = ? WHERE id = ?", [hintText, roomId]);
        }

        return NextResponse.json({ hint: hintText });
    } catch (error: any) {
        console.error("Hint Generation Error:", error);
        return NextResponse.json({
            error: "Gagal mendapatkan petunjuk.",
            details: error.message || String(error)
        }, { status: 500 });
    }
}
