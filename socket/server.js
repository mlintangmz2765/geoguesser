const { Server } = require("socket.io");
const http = require("http");
const mysql = require("mysql2/promise");
const jwt = require("jsonwebtoken");
const { v4: uuidv4 } = require("uuid");
require("dotenv").config();

const httpServer = http.createServer();
const io = new Server(httpServer, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASSWORD || !process.env.DB_NAME || !process.env.JWT_SECRET) {
    console.error("FATAL: Missing required environment variables (DB_* or JWT_SECRET)");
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

function calculateScore(distanceKm, regionType = 'global') {
    const REGION_SCORING = {
        global: { maxScore: 5000, decayKm: 2000 },
        continent: { maxScore: 4000, decayKm: 1000 },
        subcontinent: { maxScore: 3000, decayKm: 500 },
        country: { maxScore: 2500, decayKm: 300 },
        state: { maxScore: 2000, decayKm: 150 },
        city: { maxScore: 1500, decayKm: 50 },
    };
    const params = REGION_SCORING[regionType] || REGION_SCORING.global;
    return Math.max(0, Math.round(params.maxScore * Math.exp(-distanceKm / params.decayKm)));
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
                    regionType: room.region_type || 'global'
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
                socket.emit("game-start", {
                    round: state.currentRound + 1,
                    total_rounds: room.total_rounds,
                    location: { lat: currentLoc.lat, lng: currentLoc.lng },
                    confirmedCount: guessCount,
                    totalScore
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

    socket.on("player-ready", async () => {
        try {
            const roomId = socket.roomId;
            if (!roomId || !roomStates[roomId]) return;

            const state = roomStates[roomId];
            const role = Object.keys(state.players).find(r => state.players[r]?.id === socket.user.id);
            if (!role) return;

            state.players[role].ready = true;
            io.to(roomId.toString()).emit("player-status", { role, ready: true });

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
                io.to(roomId.toString()).emit("game-start", {
                    round: 1,
                    total_rounds: room.total_rounds,
                    location: { lat: firstLoc.lat, lng: firstLoc.lng }
                });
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

            if (!state.players[role].gameId) {
                const [gs] = await pool.query(
                    "SELECT id FROM games WHERE room_id = ? AND user_id = ? AND status = 'active'",
                    [roomId, socket.user.id]
                );
                if (gs[0]) {
                    state.players[role].gameId = gs[0].id;
                    console.log(`Recovered gameId ${gs[0].id} for ${role} in room ${roomId}`);
                } else {
                    console.error(`Cannot find active game for ${role} in room ${roomId}`);
                    socket.emit("error", { message: "Game belum dimulai. Silakan kembali ke lobby." });
                    return;
                }
            }

            const actual = state.locations[state.currentRound];
            const distance = haversineDistance(data.lat, data.lng, actual.lat, actual.lng);
            const score = calculateScore(distance, state.regionType);

            await pool.query(`
        INSERT INTO rounds (game_id, round_number, location_name, guess_lat, guess_lng, actual_lat, actual_lng, distance_km, score)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [state.players[role].gameId, state.currentRound + 1, actual.name, data.lat, data.lng, actual.lat, actual.lng, Math.round(distance * 100) / 100, score]);

            state.players[role].guesses[state.currentRound] = {
                lat: data.lat, lng: data.lng, distance, score
            };

            const guessCount = Object.values(state.players).filter(p => p.guesses[state.currentRound]).length;
            io.to(roomId.toString()).emit("opponent-guessed", { role, username: socket.user.username, guessCount });

            const otherRole = role === "host" ? "guest" : "host";
            if (state.players[otherRole]?.guesses[state.currentRound]) {
                await finishRound(roomId);
            }
        } catch (err) {
            console.error("Submit guess error:", err);
            socket.emit("error", { message: "Gagal menyimpan tebakan. Coba lagi." });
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
            await pool.query("UPDATE games SET current_round = ?, total_score = ? WHERE id = ?", [state.currentRound, state.players.host.guesses.reduce((s, g) => s + g.score, 0), state.players.host.gameId]);
            await pool.query("UPDATE games SET current_round = ?, total_score = ? WHERE id = ?", [state.currentRound, state.players.guest.guesses.reduce((s, g) => s + g.score, 0), state.players.guest.gameId]);
            io.to(roomId.toString()).emit("round-result", roundResult);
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
