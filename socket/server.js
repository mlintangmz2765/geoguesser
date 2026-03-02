const { Server } = require("socket.io");
const http = require("http");
const mysql = require("mysql2/promise");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const httpServer = http.createServer();
const io = new Server(httpServer, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const requiredEnv = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME", "JWT_SECRET"];
const missingEnv = requiredEnv.filter(key => process.env[key] === undefined || process.env[key] === null);

if (missingEnv.length > 0) {
    console.error(`FATAL: Missing required environment variables: ${missingEnv.join(", ")}`);
    process.exit(1);
}

const dbConfig = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
};

let pool;

function haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculateScore(distanceKm, regionType = 'global', hintUsed = false) {
    const REGION_SCORING = {
        global: { maxScore: 5000, decayKm: 2000 },
        continent: { maxScore: 3500, decayKm: 800 },
        subcontinent: { maxScore: 2500, decayKm: 400 },
        country: { maxScore: 1500, decayKm: 200 },
        province: { maxScore: 1000, decayKm: 100 },
        city: { maxScore: 500, decayKm: 25 },
    };
    const params = REGION_SCORING[regionType] || REGION_SCORING.global;
    let score = Math.max(0, Math.round(params.maxScore * Math.exp(-distanceKm / params.decayKm)));

    if (hintUsed) {
        score = Math.round(score * 0.7);
    }

    return score;
}

const roomStates = {};

io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error("Authentication required"));
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.user = decoded;
        next();
    } catch (err) {
        next(new Error("Invalid token"));
    }
});

io.on("connection", (socket) => {
    console.log(`User connected: ${socket.user.username}`);

    socket.on("join-room", async (roomId) => {
        try {
            if (!pool) pool = mysql.createPool(dbConfig);

            const [rooms] = await pool.query("SELECT * FROM multiplayer_rooms WHERE id = ?", [roomId]);
            const room = rooms[0];
            if (!room) return socket.emit("error", { message: "Room tidak ditemukan" });

            if (room.host_id !== socket.user.id && room.guest_id !== socket.user.id) {
                return socket.emit("error", { message: "Akses ditolak" });
            }

            socket.join(roomId.toString());
            socket.roomId = roomId;

            if (!roomStates[roomId]) {
                roomStates[roomId] = {
                    players: {},
                    currentRound: 0,
                    totalRounds: room.total_rounds,
                    locations: JSON.parse(room.locations_json),
                    status: room.status,
                    regionType: room.region_type || 'global',
                    hintsEnabled: room.hints_enabled === 1 || room.hints_enabled === true
                };
            }

            const state = roomStates[roomId];
            const role = room.host_id === socket.user.id ? "host" : "guest";

            if (!state.players[role]) {
                state.players[role] = {
                    id: socket.user.id,
                    username: socket.user.username,
                    socketId: socket.id,
                    ready: false,
                    guesses: []
                };
            } else {
                state.players[role].socketId = socket.id;
            }

            if (state.status === "active" && !state.players[role].gameId) {
                const [gs] = await pool.query(
                    "SELECT id, current_round FROM games WHERE room_id = ? AND user_id = ? AND status = 'active'",
                    [roomId, socket.user.id]
                );
                if (gs[0]) {
                    state.players[role].gameId = gs[0].id;
                    state.players[role].ready = true;
                    state.currentRound = Math.max(state.currentRound, gs[0].current_round);
                    const [rds] = await pool.query(
                        "SELECT round_number, guess_lat, guess_lng, distance_km, score FROM rounds WHERE game_id = ?",
                        [gs[0].id]
                    );
                    rds.forEach(r => {
                        state.players[role].guesses[r.round_number - 1] = {
                            lat: r.guess_lat, lng: r.guess_lng, distance: r.distance_km, score: r.score
                        };
                    });
                }
            }

            io.to(roomId.toString()).emit("player-joined", {
                username: socket.user.username,
                role,
                players: Object.keys(state.players).map(r => ({
                    role: r,
                    username: state.players[r].username,
                    ready: state.players[r].ready
                }))
            });

            if (state.status === "active") {
                const currentLoc = state.locations[state.currentRound];
                const guessCount = Object.values(state.players).filter(p => p.guesses[state.currentRound]).length;
                const totalScore = state.players[role].guesses.reduce((s, g) => s + (g?.score || 0), 0);
                const elapsed = state.roundStartTime ? Math.floor((Date.now() - state.roundStartTime) / 1000) : 0;
                const timeLeft = Math.max(0, 120 - elapsed);

                socket.emit("game-start", {
                    round: state.currentRound + 1,
                    total_rounds: room.total_rounds,
                    location: { lat: currentLoc.lat, lng: currentLoc.lng },
                    confirmedCount: guessCount,
                    totalScore,
                    timeLeft
                });

                const otherRole = role === "host" ? "guest" : "host";
                if (state.players[otherRole]?.ready) {
                    socket.emit("player-status", { role: otherRole, ready: true });
                }

                const currentGuessCount = Object.values(state.players).filter(p => p.guesses[state.currentRound]).length;
                if (currentGuessCount > 0) {
                    socket.emit("opponent-guessed", {
                        role: otherRole,
                        guessCount: currentGuessCount
                    });
                }

                if (state.players.host?.guesses[state.currentRound] &&
                    state.players.guest?.guesses[state.currentRound]) {
                    await finishRound(roomId);
                }
            } else if (state.players.host && state.players.guest) {
                io.to(roomId.toString()).emit("room-ready", { message: "Semua pemain sudah bergabung!" });
            }
        } catch (err) {
            console.error("Join room error:", err);
        }
    });

    socket.on("add-ai-player", async () => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;

            const state = roomStates[roomId];
            const room = (await pool.query("SELECT * FROM multiplayer_rooms WHERE id = ?", [roomId]))[0][0];

            if (room.host_id !== socket.user.id || state.players.guest) return;

            await pool.query('UPDATE multiplayer_rooms SET guest_id = 1, guest_username = ? WHERE id = ?', ["AI", roomId]);

            state.players.guest = {
                id: 1,
                username: "AI",
                socketId: "ai-bot",
                ready: true,
                guesses: [],
                isAi: true
            };

            io.to(roomId.toString()).emit("player-joined", {
                username: "AI",
                role: "guest",
                players: Object.keys(state.players).map(r => ({
                    role: r,
                    username: state.players[r].username,
                    ready: state.players[r].ready
                }))
            });

            if (state.players.host && state.players.guest) {
                io.to(roomId.toString()).emit("room-ready", { message: "Semua pemain sudah bergabung!" });
            }

            console.log(`AI added to room ${roomId}`);

        } catch (err) {
            console.error("Add AI error:", err);
            socket.emit("error", { message: "Gagal menambahkan AI." });
        }
    });

    socket.on("remove-ai-player", async () => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;

            const state = roomStates[roomId];
            const room = (await pool.query("SELECT * FROM multiplayer_rooms WHERE id = ?", [roomId]))[0][0];

            if (room.host_id !== socket.user.id || !state.players.guest || !state.players.guest.isAi) return;

            await pool.query('UPDATE multiplayer_rooms SET guest_id = NULL, guest_username = NULL WHERE id = ?', [roomId]);

            delete state.players.guest;

            io.to(roomId.toString()).emit("player-joined", {
                players: Object.keys(state.players).map(r => ({
                    role: r,
                    username: state.players[r].username,
                    ready: state.players[r].ready
                }))
            });

            console.log(`AI removed from room ${roomId}`);

        } catch (err) {
            console.error("Remove AI error:", err);
            socket.emit("error", { message: "Gagal menghapus AI." });
        }
    });

    socket.on("player-ready", async () => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;

            const state = roomStates[roomId];
            const role = Object.keys(state.players).find(r => state.players[r]?.id === socket.user.id);
            if (!role) return;

            state.players[role].ready = true;
            io.to(roomId.toString()).emit("player-status", { role, ready: true });

            io.to(roomId.toString()).emit("player-joined", {
                players: Object.keys(state.players).map(r => ({
                    role: r,
                    username: state.players[r].username,
                    ready: state.players[r].ready
                }))
            });

            if (state.players.host?.ready && state.players.guest?.ready) {
                if (state.status === "active") return;
                state.status = "active";
                state.currentRound = 0;
                await pool.query("UPDATE multiplayer_rooms SET status = ? WHERE id = ?", ["active", roomId]);

                const [rooms] = await pool.query("SELECT * FROM multiplayer_rooms WHERE id = ?", [roomId]);
                const room = rooms[0];

                for (const r of ["host", "guest"]) {
                    const gameId = uuidv4();
                    state.players[r].gameId = gameId;
                    await pool.query(`
            INSERT INTO games (id, user_id, mode, region_type, region_value, locations_json, total_rounds, current_round, status, room_id)
            VALUES (?, ?, 'multi', ?, ?, ?, ?, 0, 'active', ?)
          `, [gameId, state.players[r].id, room.region_type, room.region_value, room.locations_json, room.total_rounds, roomId]);
                }

                const firstLoc = state.locations[0];
                state.roundStartTime = Date.now();

                for (const r of ["host", "guest"]) {
                    const p = state.players[r];
                    if (p && p.socketId && p.socketId !== "ai-bot") {
                        io.to(p.socketId).emit("game-start", {
                            round: 1,
                            total_rounds: room.total_rounds,
                            location: { lat: firstLoc.lat, lng: firstLoc.lng },
                            timeLeft: 120,
                            gameId: p.gameId
                        });
                    }
                }

                if (state.players.guest && state.players.guest.isAi) {
                    triggerAiGuess(roomId, 0);
                }
            }
        } catch (err) {
            console.error("Player ready error:", err);
        }
    });

    socket.on("submit-guess", async (data) => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;

            const state = roomStates[roomId];
            const role = Object.keys(state.players).find(r => state.players[r]?.id === socket.user.id);
            if (!role) return;

            await processGuess(roomId, role, data);
        } catch (err) {
            console.error("Submit guess error:", err);
            socket.emit("error", { message: "Gagal menyimpan tebakan. Coba lagi." });
        }
    });

    async function processGuess(roomId, role, data) {
        const state = roomStates[roomId];
        if (!state || !state.players[role]) return;

        if (!state.players[role].gameId) {
            const [gs] = await pool.query(
                "SELECT id FROM games WHERE room_id = ? AND user_id = ? AND status = 'active'",
                [roomId, state.players[role].id]
            );
            if (gs[0]) {
                state.players[role].gameId = gs[0].id;
                console.log(`Recovered gameId ${gs[0].id} for ${role} in room ${roomId}`);
            } else {
                console.error(`Cannot find active game for ${role} in room ${roomId}`);
                if (role !== "guest" || !state.players[role].isAi) {
                    io.to(state.players[role].socketId).emit("error", { message: "Game belum dimulai. Silakan kembali ke lobby." });
                }
                return;
            }
        }

        const actual = state.locations[state.currentRound];
        let distance = 0;
        let score = 0;

        const isInvalidGuess = data.lat === null || data.lng === null || isNaN(parseFloat(data.lat)) || isNaN(parseFloat(data.lng));

        if (!isInvalidGuess) {
            distance = haversineDistance(parseFloat(data.lat), parseFloat(data.lng), actual.lat, actual.lng);
            score = calculateScore(distance, state.regionType, data.hintUsed);
        } else {
            distance = 0;
            score = 0;
        }

        await pool.query(`
    INSERT INTO rounds (game_id, round_number, location_name, guess_lat, guess_lng, actual_lat, actual_lng, distance_km, score)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [state.players[role].gameId, state.currentRound + 1, actual.name, data.lat, data.lng, actual.lat, actual.lng, Math.round(distance * 100) / 100, score]);

        state.players[role].guesses[state.currentRound] = {
            lat: data.lat, lng: data.lng, distance, score
        };

        const guessCount = Object.values(state.players).filter(p => p.guesses[state.currentRound]).length;
        const username = state.players[role].username;
        io.to(roomId.toString()).emit("opponent-guessed", { role, username, guessCount });

        const otherRole = role === "host" ? "guest" : "host";
        if (state.players[otherRole]?.guesses[state.currentRound]) {
            await finishRound(roomId);
        }
    }

    async function triggerAiGuess(roomId, roundIndex) {
        const state = roomStates[roomId];
        if (!state || !state.players.guest || !state.players.guest.isAi) return;

        const delayMs = Math.floor(Math.random() * (25000 - 10000 + 1) + 10000);
        console.log(`AI Bot will guess in ${delayMs / 1000} seconds for room ${roomId} round ${roundIndex + 1}`);

        setTimeout(async () => {
            const currentState = roomStates[roomId];
            if (!currentState || currentState.currentRound !== roundIndex || currentState.players.guest.guesses[roundIndex]) {
                console.log(`AI Guess for room ${roomId} aborted (round changed or already guessed)`);
                return;
            }

            const targetLocation = currentState.locations[roundIndex];
            console.log(`AI Bot querying vision API for coordinates...`);

            try {
                const frontendPort = process.env.PORT || 3000;
                const nextUrl = `http://localhost:${frontendPort}/api/ai/guess`;

                const res = await fetch(nextUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ lat: targetLocation.lat, lng: targetLocation.lng })
                });

                let guessData = { lat: 0, lng: 0 };
                if (res.ok) {
                    guessData = await res.json();
                } else {
                    console.error("AI Vision API failed, using fallback guess.");
                    guessData = {
                        lat: targetLocation.lat + (+ (Math.random() - 0.5) * 10),
                        lng: targetLocation.lng + (+ (Math.random() - 0.5) * 10)
                    };
                }

                console.log(`AI Bot executing guess: lat ${guessData.lat}, lng ${guessData.lng}`);
                await processGuess(roomId, "guest", { lat: guessData.lat, lng: guessData.lng, hintUsed: false });

            } catch (err) {
                console.error("Failed to execute AI guess timeout:", err);
            }
        }, delayMs);
    }

    socket.on("toggle-hints", async (data) => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;
            const state = roomStates[roomId];
            if (state.players.host?.id !== socket.user.id) return;

            state.hintsEnabled = data.enabled;
            io.to(roomId.toString()).emit("hints-updated", { enabled: data.enabled });

            await pool.query("UPDATE multiplayer_rooms SET hints_enabled = ? WHERE id = ?", [data.enabled ? 1 : 0, roomId]);
        } catch (err) {
            console.error("Toggle hints error:", err);
        }
    });

    socket.on("player-relocate", async (data) => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;
            const state = roomStates[roomId];

            state.locations[state.currentRound] = {
                ...state.locations[state.currentRound],
                lat: data.location.lat,
                lng: data.location.lng,
                name: state.locations[state.currentRound].name || "Relocated Location"
            };

            io.to(roomId.toString()).emit("room-relocated", {
                location: data.location
            });

            await pool.query("UPDATE multiplayer_rooms SET locations_json = ? WHERE id = ?", [
                JSON.stringify(state.locations),
                roomId
            ]);

            for (const r of ["host", "guest"]) {
                if (state.players[r]?.gameId) {
                    await pool.query("UPDATE games SET locations_json = ? WHERE id = ?", [
                        JSON.stringify(state.locations),
                        state.players[r].gameId
                    ]);
                }
            }
        } catch (err) {
            console.error("Relocation error:", err);
        }
    });

    socket.on("force-skip-round", async () => {
        try {
            const roomId = socket.roomId;
            console.log(`Force skip requested for room ${roomId} by user ${socket.user.username}`);
            if (!roomId || !roomStates[roomId]) {
                console.log(`Room ${roomId} not found in states`);
                return;
            }
            const state = roomStates[roomId];
            console.log(`Host ID: ${state.players.host?.id}, User ID: ${socket.user.id}`);
            if (state.players.host?.id !== socket.user.id) {
                console.log("Force skip rejected: user is not host");
                return;
            }
            console.log("Executing force skip...");
            await finishRound(roomId);
        } catch (err) {
            console.error("Force skip round error:", err);
        }
    });

    socket.on("host-next-round", async (data) => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;
            const state = roomStates[roomId];
            if (state.players.host?.id !== socket.user.id) return;

            io.to(roomId.toString()).emit("trigger-next-round", data);
        } catch (err) {
            console.error("Host next round error:", err);
        }
    });

    async function finishRound(roomId) {
        const state = roomStates[roomId];
        const actual = state.locations[state.currentRound];
        for (const r of ["host", "guest"]) {
            if (!state.players[r].guesses[state.currentRound]) {
                state.players[r].guesses[state.currentRound] = { lat: null, lng: null, distance: null, score: 0 };
                if (state.players[r].gameId) {
                    await pool.query(`
                        INSERT INTO rounds (game_id, round_number, location_name, guess_lat, guess_lng, actual_lat, actual_lng, distance_km, score)
                        VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?)
                    `, [state.players[r].gameId, state.currentRound + 1, actual.name, actual.lat, actual.lng, null, 0]);
                }
            }
        }

        const hostGuess = state.players.host.guesses[state.currentRound];
        const guestGuess = state.players.guest.guesses[state.currentRound];

        const roundResult = {
            round: state.currentRound + 1,
            actual: { lat: actual.lat, lng: actual.lng, name: actual.name, country: actual.country },
            host: {
                username: state.players.host.username,
                guess: hostGuess.lat !== null ? { lat: hostGuess.lat, lng: hostGuess.lng } : null,
                distance_km: Math.round(hostGuess.distance * 100) / 100,
                score: hostGuess.score
            },
            guest: {
                username: state.players.guest.username,
                guess: guestGuess.lat !== null ? { lat: guestGuess.lat, lng: guestGuess.lng } : null,
                distance_km: Math.round(guestGuess.distance * 100) / 100,
                score: guestGuess.score
            }
        };

        const totalToFinish = state.totalRounds || 5;
        state.currentRound++;
        if (state.currentRound >= totalToFinish) {
            const hTotal = state.players.host.guesses.reduce((s, g) => s + g.score, 0);
            const gTotal = state.players.guest.guesses.reduce((s, g) => s + g.score, 0);
            await pool.query("UPDATE games SET total_score = ?, current_round = ?, status = 'finished' WHERE id = ?", [hTotal, totalToFinish, state.players.host.gameId]);
            await pool.query("UPDATE games SET total_score = ?, current_round = ?, status = 'finished' WHERE id = ?", [gTotal, totalToFinish, state.players.guest.gameId]);
            await pool.query("UPDATE multiplayer_rooms SET status = 'finished' WHERE id = ?", [roomId]);
            roundResult.game_over = true;
            roundResult.final = {
                winner: hTotal > gTotal ? state.players.host.username : (gTotal > hTotal ? state.players.guest.username : "Seri!"),
                host: {
                    username: state.players.host.username,
                    total_score: hTotal,
                    rounds: state.players.host.guesses.map((g, i) => ({
                        round: i + 1,
                        score: g.score,
                        location_name: state.locations[i].name
                    }))
                },
                guest: {
                    username: state.players.guest.username,
                    total_score: gTotal,
                    rounds: state.players.guest.guesses.map((g, i) => ({
                        round: i + 1,
                        score: g.score,
                        location_name: state.locations[i].name
                    }))
                }
            };
            io.to(roomId.toString()).emit("round-result", roundResult);
            delete roomStates[roomId];
        } else {
            const nextLoc = state.locations[state.currentRound];
            roundResult.next_location = { lat: nextLoc.lat, lng: nextLoc.lng };
            state.roundStartTime = Date.now();
            roundResult.timeLeft = 120;

            await pool.query("UPDATE multiplayer_rooms SET current_hint = NULL WHERE id = ?", [roomId]);

            await pool.query("UPDATE games SET current_round = ?, total_score = ? WHERE id = ?", [state.currentRound, state.players.host.guesses.reduce((s, g) => s + g.score, 0), state.players.host.gameId]);
            await pool.query("UPDATE games SET current_round = ?, total_score = ? WHERE id = ?", [state.currentRound, state.players.guest.guesses.reduce((s, g) => s + g.score, 0), state.players.guest.gameId]);
            io.to(roomId.toString()).emit("round-result", roundResult);

            if (state.players.guest && state.players.guest.isAi) {
                triggerAiGuess(roomId, state.currentRound);
            }
        }
    }

    socket.on("disconnect", () => {
        if (socket.roomId) {
            socket.to(socket.roomId.toString()).emit("opponent-disconnected", { username: socket.user.username });
        }
    });
});

const PORT = process.env.SOCKET_PORT || 3001;
httpServer.listen(PORT, () => {
    console.log(`Socket server running on port ${PORT}`);
});
