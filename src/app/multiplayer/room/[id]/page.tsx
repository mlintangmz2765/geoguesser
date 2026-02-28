"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
    Loader2,
    MapPin,
    Flag,
    Trophy,
    Users,
    ArrowRight,
    Maximize2,
    Minimize2,
    Navigation as NavIcon,
    CheckCircle2,
    Play,
    Trash2,
    Copy,
    ChevronDown,
    ChevronUp
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getSocket, disconnectSocket } from "@/lib/socket";
import { findStreetView } from "@/lib/streetview";
import { useToast } from "@/components/Toast";
import Compass from "@/components/Compass";
import { getDynamicRegionCenter } from "@/lib/map-utils";
import { useConfirm } from "@/components/ConfirmModal";
import { REGION_SCORING } from "@/lib/scoring";

declare global {
    interface Window {
        google: any;
    }
}

export default function MultiplayerRoom() {
    const { id } = useParams();

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            window.location.href = "/";
        }
    }, []);

    const { showToast } = useToast();
    const { showConfirm } = useConfirm();
    const [room, setRoom] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [googleReady, setGoogleReady] = useState(false);
    const [socket, setSocket] = useState<any>(null);

    const [players, setPlayers] = useState<any[]>([]);
    const [opponentReady, setOpponentReady] = useState(false);
    const [isReady, setIsReady] = useState(false);
    const [isHost, setIsHost] = useState(false);
    const [myRole, setMyRole] = useState<string>("");
    const [gameStarted, setGameStarted] = useState(false);
    const [roundInfo, setRoundInfo] = useState<any>(null);
    const [showPlayers, setShowPlayers] = useState(false);

    const [panorama, setPanorama] = useState<any>(null);
    const [guessMap, setGuessMap] = useState<any>(null);
    const [guessMarker, setGuessMarker] = useState<any>(null);

    const [submitting, setSubmitting] = useState(false);
    const [confirmedCount, setConfirmedCount] = useState(0);
    const [heading, setHeading] = useState(0);
    const [result, setResult] = useState<any>(null);
    const [summary, setSummary] = useState<any>(null);
    const [mapExpanded, setMapExpanded] = useState(false);

    const streetviewRef = useRef<HTMLDivElement>(null);


    const guessMapCallback = useCallback((node: HTMLDivElement | null) => {
        if (node && window.google && googleReady) {
            const map = new window.google.maps.Map(node, {
                center: { lat: 20, lng: 0 },
                zoom: 2,
                mapTypeId: 'roadmap',
                disableDefaultUI: true,
                zoomControl: true,
                gestureHandling: 'greedy',
                styles: mapStyles
            });

            map.addListener('click', (e: any) => {
                const clickPos = { lat: e.latLng.lat(), lng: e.latLng.lng() };
                setGuessMarker((prev: any) => {
                    if (prev) {
                        prev.setPosition(clickPos);
                        return prev;
                    }
                    const marker = new window.google.maps.Marker({
                        position: clickPos,
                        map: map,
                        icon: {
                            path: window.google.maps.SymbolPath.CIRCLE,
                            scale: 10,
                            fillColor: '#6366f1',
                            fillOpacity: 1,
                            strokeColor: '#ffffff',
                            strokeWeight: 3
                        },
                        draggable: true,
                        animation: window.google.maps.Animation.DROP
                    });
                    return marker;
                });
            });
            setGuessMap(map);
        }
    }, [googleReady]);

    useEffect(() => {
        if (guessMap && window.google && room) {
            getDynamicRegionCenter(room.region_type, room.region_value, window.google).then(centerConfig => {
                guessMap.setCenter({ lat: centerConfig.lat, lng: centerConfig.lng });
                guessMap.setZoom(centerConfig.zoom);
            });
        }
    }, [guessMap, room]);

    useEffect(() => {
        init();
        return () => {
            disconnectSocket();
        };
    }, [id]);

    const init = async () => {
        try {
            const token = localStorage.getItem("token");
            if (!token) throw new Error("Authentication required");

            const res = await fetch(`/api/multiplayer/room/${id}`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            if (data.room.status === "finished") {
                const hostScore = data.host.game?.total_score || 0;
                const guestScore = data.guest?.game?.total_score || 0;
                const winner = hostScore > guestScore
                    ? data.room.host_username
                    : (guestScore > hostScore ? data.room.guest_username : "Seri!");

                setSummary({
                    winner,
                    host: { username: data.room.host_username, total_score: hostScore, rounds: data.host.rounds },
                    guest: { username: data.room.guest_username, total_score: guestScore, rounds: data.guest.rounds }
                });
                setRoom(data.room);
                setLoading(false);
                return;
            }

            setRoom(data.room);

            const user = JSON.parse(localStorage.getItem("user") || "{}");
            const amHost = data.room.host_id === user.id;
            setIsHost(amHost);
            setMyRole(amHost ? "host" : "guest");

            const roomPlayers: any[] = [];
            if (data.room.host_username) {
                roomPlayers.push({ username: data.room.host_username, role: "host", ready: false });
            }
            if (data.room.guest_username) {
                roomPlayers.push({ username: data.room.guest_username, role: "guest", ready: false });
            }
            setPlayers(roomPlayers);

            const s = getSocket(token);
            setSocket(s);
            s.emit("join-room", id);

            s.on("player-joined", (joinData: any) => {
                const updatedPlayers = joinData.players.map((p: any) => ({
                    ...p,
                    ready: p.ready || false
                }));
                setPlayers(updatedPlayers);
                const otherRole = amHost ? "guest" : "host";
                const otherPlayer = joinData.players.find((p: any) => p.role === otherRole);
                if (otherPlayer?.ready) setOpponentReady(true);
            });

            s.on("player-status", (statusData: any) => {
                const myR = amHost ? "host" : "guest";
                if (statusData.role !== myR) {
                    setOpponentReady(statusData.ready);
                }
            });

            s.on("game-start", (startData: any) => {
                setGameStarted(true);
                setShowPlayers(false);
                const loc = { lat: parseFloat(startData.location.lat), lng: parseFloat(startData.location.lng) };
                setRoundInfo({ number: startData.round, total: startData.total_rounds, score: startData.totalScore || 0, location: loc });
                setConfirmedCount(startData.confirmedCount || 0);
                loadGoogleMaps(loc);
            });

            s.on("opponent-guessed", (data: any) => {
                setConfirmedCount(data.guessCount || 1);
            });

            s.on("round-result", (data: any) => {
                setResult(data);
                const user = JSON.parse(localStorage.getItem("user") || "{}");
                const myRole = data.host.username === user.username ? "host" : "guest";
                setRoundInfo((prev: any) => ({
                    ...prev,
                    score: prev.score + data[myRole].score
                }));
                setConfirmedCount(0);
                setSubmitting(false);
            });

            s.on("opponent-disconnected", (data: any) => {
                showToast(`${data.username} terputus dari game.`, "error");
            });
            s.on("trigger-next-round", (triggerData: any) => {
                if (triggerData?.isFinal) {
                    setTriggerSummary(true);
                } else {
                    setTriggerNext(true);
                }
            });

            s.on("error", (data: any) => {
                showToast(data.message, "error");
                setSubmitting(false);
            });

        } catch (err: any) {
            showToast(err.message, "error");
        } finally {
            setLoading(false);
        }
    };

    const loadGoogleMaps = (location: any) => {
        if (!window.google) {
            const script = document.createElement("script");
            script.src = `https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}`;
            script.async = true;
            script.defer = true;
            script.onload = () => setGoogleReady(true);
            document.head.appendChild(script);
        } else {
            setGoogleReady(true);
        }
    };

    useEffect(() => {
        if (googleReady && gameStarted && roundInfo?.location && !panorama && streetviewRef.current) {
            initGameUI(roundInfo.location);
        }
    }, [googleReady, gameStarted, roundInfo, panorama]);

    const initGameUI = (location: any) => {
        const pos = { lat: parseFloat(location.lat), lng: parseFloat(location.lng) };
        if (streetviewRef.current) {
            const pano = new window.google.maps.StreetViewPanorama(streetviewRef.current, {
                pov: { heading: Math.random() * 360, pitch: 0 },
                zoom: 0,
                addressControl: false,
                showRoadLabels: false,
                linksControl: true,
                panControl: true,
                zoomControl: true,
                fullscreenControl: false,
                motionTracking: false,
                motionTrackingControl: false
            });

            pano.addListener("pov_changed", () => {
                setHeading(pano.getPov().heading);
            });

            setPanorama(pano);
            findStreetView(pano, pos, window.google);
        }
    };

    const handleReady = () => {
        if (socket) {
            socket.emit("player-ready");
            setIsReady(true);
        }
    };

    const handleConfirmGuess = () => {
        if (!guessMarker || submitting || !socket) return;
        setSubmitting(true);
        setConfirmedCount(prev => Math.min(prev + 1, players.length));
        const pos = { lat: guessMarker.getPosition().lat(), lng: guessMarker.getPosition().lng() };
        socket.emit("submit-guess", pos);
    };

    const [triggerNext, setTriggerNext] = useState(false);
    const [triggerSummary, setTriggerSummary] = useState(false);

    useEffect(() => {
        if (triggerNext && result) {
            executeNextRound();
            setTriggerNext(false);
        }
    }, [triggerNext, result]);

    useEffect(() => {
        if (triggerSummary && result) {
            setSummary(result.final);
            setResult(null);
            setTriggerSummary(false);
        }
    }, [triggerSummary, result]);

    const handleNextRound = () => {
        if (!isHost || !result) return;
        socket?.emit("host-next-round", { isFinal: result.game_over });
    };

    const executeNextRound = () => {
        if (!result || !result.next_location) return;

        const nextLoc = {
            lat: parseFloat(result.next_location.lat.toString()),
            lng: parseFloat(result.next_location.lng.toString())
        };
        const nextRound = result.round + 1;
        setRoundInfo((prev: any) => ({
            ...prev,
            number: nextRound,
            location: nextLoc
        }));

        setResult(null);
        if (guessMarker) guessMarker.setMap(null);
        setGuessMarker(null);
        setSubmitting(false);
        setConfirmedCount(0);

        if (panorama && window.google) findStreetView(panorama, nextLoc, window.google);
        if (guessMap && window.google) {
            getDynamicRegionCenter(
                room?.region_type || "global",
                room?.region_value || "global",
                window.google
            ).then(centerConfig => {
                guessMap.setCenter({ lat: centerConfig.lat, lng: centerConfig.lng });
                guessMap.setZoom(centerConfig.zoom);
            });
        }
    };


    const handleForceSkip = () => {
        if (socket && isHost) {
            showToast("Mengirim perintah paksa selesaikan...", "info");
            socket.emit("force-skip-round");
        }
    };

    if (loading) {
        return (
            <div className="h-screen bg-black flex flex-col items-center justify-center gap-6">
                <Loader2 className="w-12 h-12 text-primary animate-spin" />
            </div>
        );
    }

    return (
        <div className="h-screen w-full bg-black relative overflow-hidden flex flex-col">
            {!gameStarted && (
                <div className="absolute inset-0 z-50 bg-[#020617] flex items-center justify-center p-6 overflow-y-auto">
                    <div className="max-w-4xl w-full space-y-12 py-10">
                        <div className="text-center space-y-4">
                            <motion.div
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className="w-24 h-24 bg-primary/20 rounded-[2.5rem] flex items-center justify-center mx-auto border border-primary/30 mb-6 shadow-[0_0_50px_rgba(var(--primary-rgb),0.2)]"
                            >
                                <Users className="w-12 h-12 text-primary" />
                            </motion.div>
                            <h2 className="text-5xl font-black tracking-tighter uppercase italic">Multiplayer Lobby</h2>
                            <div className="flex flex-col items-center gap-2">
                                <span className="text-slate-500 font-bold uppercase tracking-[0.3em] text-[10px]">Kode Room</span>
                                <div className="flex items-center gap-3 bg-white/5 border border-white/10 px-8 py-3 rounded-2xl">
                                    <span className="font-mono font-black text-3xl text-white tracking-[0.4em] translate-x-[0.2em]">{id}</span>
                                    <button
                                        onClick={() => {
                                            navigator.clipboard.writeText(String(id));
                                            showToast("Kode room disalin!", "success");
                                        }}
                                        className="text-slate-500 hover:text-white transition-colors p-2"
                                    >
                                        <Copy className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white/5 border border-white/10 rounded-[3rem] p-12 text-center space-y-10 relative overflow-hidden">
                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-primary to-transparent" />
                            <div className="space-y-4">
                                <motion.div
                                    key={players.length}
                                    initial={{ scale: 0.5, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    onClick={() => setShowPlayers(!showPlayers)}
                                    className="text-8xl font-black text-white cursor-pointer hover:scale-105 active:scale-95 transition-transform"
                                >
                                    {players.length}
                                </motion.div>
                                <p className="text-xl font-black uppercase tracking-widest text-primary">Pemain Bergabung</p>
                            </div>

                            <div className="space-y-4">
                                <button
                                    onClick={() => setShowPlayers(!showPlayers)}
                                    className="text-slate-400 hover:text-white font-bold text-xs uppercase tracking-widest flex items-center gap-2 mx-auto transition-colors"
                                >
                                    {showPlayers ? "Sembunyikan Peserta" : "Lihat Daftar Peserta"}
                                    {showPlayers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </button>

                                <AnimatePresence>
                                    {showPlayers && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: "auto", opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            className="overflow-hidden"
                                        >
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                                                {players.map((p, i) => (
                                                    <PlayerLobbyCard
                                                        key={i}
                                                        username={p.username}
                                                        role={p.role}
                                                        isMe={p.username === JSON.parse(localStorage.getItem("user") || "{}").username}
                                                        ready={p.role === (isHost ? "host" : "guest") ? isReady : opponentReady}
                                                    />
                                                ))}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </div>

                        <div className="flex flex-col md:flex-row justify-center gap-6">
                            <button
                                onClick={handleReady}
                                disabled={isReady || players.length < 2}
                                className={`px-16 py-6 rounded-[2.5rem] font-black text-2xl flex items-center gap-4 transition-all shadow-2xl ${isReady
                                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                    : "bg-primary text-white hover:scale-110 active:scale-95 disabled:opacity-50"
                                    }`}
                            >
                                {isReady ? <CheckCircle2 className="w-8 h-8" /> : <Play className="w-8 h-8 fill-current" />}
                                {isReady ? "SIAP ✓" : "SAYA SIAP!"}
                            </button>

                            {isHost && isReady && opponentReady && (
                                <button
                                    onClick={() => socket?.emit("start-game")}
                                    className="px-16 py-6 rounded-[2.5rem] font-black text-2xl flex items-center gap-4 bg-emerald-500 text-slate-950 hover:bg-emerald-400 hover:scale-110 active:scale-95 transition-all shadow-2xl shadow-emerald-500/30 animate-pulse"
                                >
                                    <Play className="w-8 h-8 fill-current" />
                                    MULAI SEKARANG!
                                </button>
                            )}
                        </div>

                        <div className="flex justify-center pt-8">
                            {isHost ? (
                                <button
                                    onClick={() => {
                                        showConfirm({
                                            title: "Hapus Room",
                                            message: "Apakah Anda yakin ingin menghapus room ini? Pemain lain akan dikeluarkan.",
                                            confirmText: "Hapus",
                                            onConfirm: async () => {
                                                const token = localStorage.getItem("token");
                                                const res = await fetch(`/api/multiplayer/room/${id}`, {
                                                    method: "DELETE",
                                                    headers: { "Authorization": `Bearer ${token}` }
                                                });
                                                if (res.ok) window.location.href = "/multiplayer";
                                            }
                                        });
                                    }}
                                    className="text-red-500/50 hover:text-red-400 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2 border border-red-500/20 px-6 py-3 rounded-full hover:bg-red-500/5 transition-all"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    Hapus Room
                                </button>
                            ) : (
                                <button
                                    onClick={() => window.location.href = "/multiplayer"}
                                    className="text-slate-500 hover:text-white font-bold uppercase tracking-widest text-[10px] flex items-center gap-2 border border-white/10 px-6 py-3 rounded-full hover:bg-white/5 transition-all"
                                >
                                    <ArrowRight className="w-4 h-4" />
                                    Keluar Room
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {gameStarted && (
                <>
                    {!result && !summary && (
                        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 w-full max-w-4xl px-6 pointer-events-none">
                            <div className="flex items-center justify-between gap-4">
                                <HUDCard label="Ronde" value={`${roundInfo?.number || 1} / ${roundInfo?.total || 5}`} icon={<NavIcon className="w-4 h-4" />} />
                                <div className="flex flex-col items-center gap-2">
                                    <div className="bg-primary/90 backdrop-blur-md px-10 py-4 rounded-3xl border border-white/20 shadow-2xl pointer-events-auto">
                                        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60 mb-1 text-center">Total Skor</div>
                                        <div className="text-3xl font-black tracking-tighter text-white tabular-nums text-center">
                                            {(roundInfo?.score || 0).toLocaleString("id-ID")}
                                        </div>
                                    </div>
                                    <AnimatePresence>
                                        <motion.div
                                            initial={{ opacity: 0, y: -10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 ${confirmedCount === players.length ? "bg-emerald-500 text-slate-950" : "bg-blue-500 text-white"
                                                }`}
                                        >
                                            <CheckCircle2 className="w-3 h-3" />
                                            {confirmedCount}/{players.length} Selesai
                                        </motion.div>
                                    </AnimatePresence>
                                </div>
                                <HUDCard
                                    label="Pemain"
                                    value={`${players.length} Peserta`}
                                    icon={<Users className="w-4 h-4 text-primary" />}
                                    onClick={() => setShowPlayers(true)}
                                    clickable
                                />
                                {isHost && confirmedCount < players.length && (
                                    <button
                                        onClick={handleForceSkip}
                                        className="bg-red-500/80 hover:bg-red-500 backdrop-blur-md px-6 py-4 rounded-3xl border border-red-400/30 shadow-2xl flex items-center gap-3 transition-all active:scale-95 text-white font-black text-[10px] uppercase tracking-widest pointer-events-auto"
                                    >
                                        <Flag className="w-4 h-4" />
                                        PAKSA SELESAIKAN
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    <div ref={streetviewRef} className="flex-1 w-full h-full" />

                    <div className="absolute right-6 top-24 z-30">
                        <Compass heading={heading} />
                    </div>

                    <motion.div
                        initial={{ y: 200, opacity: 0 }}
                        animate={(!result && !summary && gameStarted) ? { y: 0, opacity: 1, pointerEvents: "auto" } : { y: 200, opacity: 0, pointerEvents: "none" }}
                        className={`absolute right-6 bottom-6 z-30 transition-all duration-500 ${mapExpanded ? "w-[400px] h-[300px] md:w-[600px] md:h-[450px]" : "w-[300px] h-[200px]"}`}
                    >
                        <div className="relative w-full h-full glass rounded-[2.5rem] border border-white/20 overflow-hidden shadow-2xl">
                            <div ref={guessMapCallback} className="w-full h-full" />
                            <button onClick={() => setMapExpanded(!mapExpanded)} className="absolute top-4 right-4 w-10 h-10 bg-black/60 backdrop-blur-md rounded-xl flex items-center justify-center text-white border border-white/10">
                                {mapExpanded ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                            </button>
                            <div className="absolute bottom-4 inset-x-4">
                                <button
                                    disabled={!guessMarker || submitting}
                                    onClick={handleConfirmGuess}
                                    className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${guessMarker ? "bg-primary text-primary-foreground" : "bg-black/60 text-white/30"}`}
                                >
                                    {submitting ? "MENUNGGU LAWAN..." : "KONFIRMASI TEBAKAN"}
                                </button>
                            </div>
                        </div>
                    </motion.div>

                    <AnimatePresence>
                        {result && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="absolute inset-0 z-[100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6"
                            >
                                <motion.div
                                    initial={{ scale: 0.9, y: 20 }}
                                    animate={{ scale: 1, y: 0 }}
                                    className="glass max-w-6xl w-full rounded-[3rem] border border-white/20 overflow-hidden flex flex-col md:flex-row shadow-2xl h-full max-h-[85vh]"
                                >
                                    <div className="w-full md:w-[350px] p-8 md:p-10 flex flex-col justify-between bg-white/5 border-b md:border-b-0 md:border-r border-white/10">
                                        <div className="space-y-8">
                                            <div className="space-y-4">
                                                <div className="w-14 h-14 bg-emerald-500/20 rounded-2xl flex items-center justify-center border border-emerald-500/30">
                                                    <Trophy className="w-8 h-8 text-emerald-400" />
                                                </div>
                                                <div>
                                                    <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-white/40 mb-2">Hasil Ronde {result.round}</h2>
                                                    <p className="text-2xl font-black tracking-tight leading-tight text-white">{result.actual.name}, {result.actual.country}</p>
                                                </div>
                                            </div>

                                            <div className="space-y-3">
                                                <ResultStatCard label="Jarak" value={result[myRole].distance_km === null ? "Tidak menebak" : `${result[myRole].distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`} />
                                                <div className="h-px bg-white/10 my-4" />
                                                <ResultStatCard
                                                    label={`Lawan (${players.find(p => p.username !== JSON.parse(localStorage.getItem("user") || "{}").username)?.username})`}
                                                    value={result[myRole === "host" ? "guest" : "host"].distance_km === null ? "Tidak menebak" : `+${result[myRole === "host" ? "guest" : "host"].score.toLocaleString("id-ID")}`}
                                                    subtext={result[myRole === "host" ? "guest" : "host"].distance_km === null ? undefined : `${result[myRole === "host" ? "guest" : "host"].distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`}
                                                />
                                            </div>
                                        </div>

                                        {isHost ? (
                                            <button
                                                onClick={handleNextRound}
                                                className="w-full bg-white text-slate-950 py-5 rounded-[1.5rem] font-black text-lg flex items-center justify-center gap-3 hover:bg-slate-200 transition-all shadow-xl active:scale-95"
                                            >
                                                {result.game_over ? "HASIL AKHIR" : "RONDE LANJUT"}
                                                <ArrowRight className="w-5 h-5" />
                                            </button>
                                        ) : (
                                            <div className="w-full bg-white/5 border border-white/10 py-5 rounded-[1.5rem] flex items-center justify-center gap-3">
                                                <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                                                <span className="font-black text-sm uppercase tracking-widest text-slate-400">Menunggu Host...</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex-1 relative bg-black/40">
                                        <MultiplayerResultMap
                                            actual={result.actual}
                                            hostGuess={result.host.guess}
                                            guestGuess={result.guest.guess}
                                            hostName={result.host.username}
                                            guestName={result.guest.username}
                                        />
                                        <div className="absolute top-6 left-6 flex flex-col gap-2">
                                            <MapLegend label="Titik Asli" color="#10b981" />
                                            <MapLegend label={result.host.username} color="#6366f1" />
                                            <MapLegend label={result.guest.username} color="#f59e0b" />
                                        </div>
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </>
            )}

            <AnimatePresence>
                {summary && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 z-[110] bg-[#020617] flex items-center justify-center p-6 overflow-y-auto"
                    >
                        <div className="max-w-4xl w-full text-center space-y-12">
                            <motion.div
                                initial={{ scale: 0.5, y: 20 }}
                                animate={{ scale: 1, y: 0 }}
                                transition={{ type: "spring", damping: 15 }}
                            >
                                <Trophy className="w-32 h-32 text-yellow-500 mx-auto drop-shadow-[0_0_30px_rgba(234,179,8,0.3)]" />
                            </motion.div>
                            <div className="space-y-4">
                                <h2 className="text-7xl font-black tracking-tighter uppercase italic drop-shadow-[0_0_30px_rgba(255,255,255,0.1)]">Game Selesai!</h2>
                                {room && (
                                    <p className="text-slate-500 font-bold uppercase tracking-widest text-lg">
                                        Poin Maksimal: {((REGION_SCORING[room.region_type]?.maxScore || 5000) * (room.total_rounds || 5)).toLocaleString("id-ID")}
                                    </p>
                                )}
                                <p className="text-emerald-400 text-3xl font-black uppercase tracking-widest bg-emerald-500/10 inline-block px-10 py-3 rounded-2xl border border-emerald-500/20 drop-shadow-[0_0_15px_rgba(52,211,153,0.3)]">
                                    {summary.winner === "Seri!" ? "HASIL SERI!" : `PEMENANG: ${summary.winner}`}
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <SummaryPlayerCard username={summary.host.username} score={summary.host.total_score} isWinner={summary.winner === summary.host.username} role="HOST" />
                                <SummaryPlayerCard username={summary.guest.username} score={summary.guest.total_score} isWinner={summary.winner === summary.guest.username} role="GUEST" />
                            </div>

                            <div className="bg-white/5 border border-white/10 rounded-[2.5rem] overflow-hidden backdrop-blur-xl">
                                <div className="bg-white/5 px-8 py-5 border-b border-white/10 flex items-center justify-between">
                                    <div className="text-[10px] font-black uppercase tracking-widest text-white/30 truncate max-w-[100px]">{summary.host.username}</div>
                                    <h3 className="text-base font-black uppercase tracking-[0.3em] italic text-emerald-400">Detail Ronde</h3>
                                    <div className="text-[10px] font-black uppercase tracking-widest text-white/30 text-right truncate max-w-[100px]">{summary.guest.username}</div>
                                </div>
                                <div className="divide-y divide-white/10">
                                    {(summary.host.rounds || []).map((hr: any, idx: number) => {
                                        const gr = summary.guest.rounds ? summary.guest.rounds[idx] : null;
                                        return (
                                            <div key={idx} className="px-8 py-6 grid grid-cols-[1fr_auto_1fr] items-center gap-10 hover:bg-white/5 transition-colors group">
                                                <div className="text-left">
                                                    <div className="text-3xl font-black text-white group-hover:text-emerald-400 transition-colors">{hr.score.toLocaleString("id-ID")}</div>
                                                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Poin</div>
                                                </div>
                                                <div className="flex flex-col items-center">
                                                    <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[10px] font-black text-white/40 mb-2">
                                                        {idx + 1}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest text-center truncate max-w-[150px]">{hr.location_name}</div>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-3xl font-black text-white group-hover:text-emerald-400 transition-colors">
                                                        {gr ? gr.score.toLocaleString("id-ID") : "-"}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Poin</div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <button
                                onClick={() => window.location.href = "/dashboard"}
                                className="bg-white text-slate-950 px-16 py-6 rounded-[2.5rem] font-black text-2xl shadow-2xl hover:scale-105 active:scale-95 transition-all"
                            >
                                KEMBALI KE DASHBOARD
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {gameStarted && showPlayers && (
                    <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="glass max-w-md w-full rounded-[2.5rem] border border-white/20 p-8 space-y-6"
                        >
                            <div className="flex items-center justify-between">
                                <h3 className="text-xl font-black uppercase tracking-widest italic">Daftar Peserta</h3>
                                <button onClick={() => setShowPlayers(false)} className="text-slate-500 hover:text-white transition-colors">
                                    <ChevronUp className="w-6 h-6" />
                                </button>
                            </div>
                            <div className="space-y-4">
                                {players.map((p, i) => (
                                    <PlayerLobbyCard
                                        key={i}
                                        username={p.username}
                                        role={p.role}
                                        isMe={p.username === JSON.parse(localStorage.getItem("user") || "{}").username}
                                        ready={true}
                                    />
                                ))}
                            </div>
                            <button
                                onClick={() => setShowPlayers(false)}
                                className="w-full py-4 rounded-2xl bg-white/10 hover:bg-white/20 font-black text-xs uppercase tracking-[0.2em] transition-all text-white"
                            >
                                TUTUP
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

function PlayerLobbyCard({ username, role, isMe, ready }: any) {
    return (
        <div className={`p-6 rounded-3xl border flex items-center justify-between transition-all ${ready ? "bg-emerald-500/10 border-emerald-500/30" : "bg-white/5 border-white/10"}`}>
            <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${ready ? "bg-emerald-500/20 border-emerald-400/30 text-emerald-400" : "bg-white/10 border-white/10 text-slate-500"}`}>
                    <Users className="w-5 h-5" />
                </div>
                <div className="text-left">
                    <span className="block text-[8px] font-black uppercase tracking-widest text-white/40 mb-0.5">{role}</span>
                    <h4 className="font-black text-sm text-white">{username} {isMe && <span className="text-emerald-400">(Anda)</span>}</h4>
                </div>
            </div>
            <div className={`text-[9px] font-black px-3 py-1.5 rounded-lg ${ready ? "bg-emerald-500 text-slate-950" : "bg-white/5 text-slate-500 border border-white/10"}`}>
                {ready ? "READY" : "WAITING"}
            </div>
        </div>
    );
}

function HUDCard({ label, value, icon, onClick, clickable }: any) {
    return (
        <button
            onClick={onClick}
            disabled={!clickable}
            className={`bg-black/80 backdrop-blur-md px-6 py-4 rounded-3xl border border-white/10 shadow-2xl flex items-center gap-4 pointer-events-auto transition-all ${clickable ? "hover:bg-white/10 active:scale-95 cursor-pointer" : "cursor-default"
                }`}
        >
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center border border-white/10 text-emerald-400">{icon}</div>
            <div className="text-left">
                <div className="text-[10px] font-black uppercase tracking-widest text-white/40 mb-1 leading-none">{label}</div>
                <div className="text-lg font-black text-white/90 leading-none">{value}</div>
            </div>
        </button>
    );
}

function ResultStatCard({ label, value, color = "text-white", subtext }: any) {
    return (
        <div className="bg-white/5 border border-white/5 p-4 rounded-2xl flex justify-between items-center group hover:bg-white/10 transition-colors">
            <div>
                <span className="block text-[9px] font-black uppercase tracking-widest text-white/40 mb-1">{label}</span>
                <span className={`text-xl font-black tabular-nums ${color}`}>{value}</span>
            </div>
            {subtext && <span className="text-xs font-bold text-slate-400">{subtext}</span>}
        </div>
    );
}

function MapLegend({ label, color }: { label: string; color: string }) {
    return (
        <div className="bg-black/80 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/10 flex items-center gap-3">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
            <span className="text-[10px] font-black uppercase tracking-widest text-white/80">{label}</span>
        </div>
    );
}

function MultiplayerResultMap({ actual, hostGuess, guestGuess, hostName, guestName }: any) {
    const mapRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (mapRef.current && window.google) {
            const map = new window.google.maps.Map(mapRef.current, {
                zoom: 2, center: actual, styles: mapStyles, disableDefaultUI: true, zoomControl: true
            });
            const bounds = new window.google.maps.LatLngBounds();
            new window.google.maps.Marker({ position: actual, map, icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 12, fillColor: '#10b981', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
            bounds.extend(actual);
            if (hostGuess) {
                new window.google.maps.Marker({ position: hostGuess, map, icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: '#6366f1', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
                new window.google.maps.Polyline({ path: [hostGuess, actual], geodesic: true, strokeColor: '#6366f1', strokeOpacity: 0.6, strokeWeight: 3, map });
                bounds.extend(hostGuess);
            }
            if (guestGuess) {
                new window.google.maps.Marker({ position: guestGuess, map, icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: '#f59e0b', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
                new window.google.maps.Polyline({ path: [guestGuess, actual], geodesic: true, strokeColor: '#f59e0b', strokeOpacity: 0.6, strokeWeight: 3, map });
                bounds.extend(guestGuess);
            }
            map.fitBounds(bounds, 100);
        }
    }, [actual, hostGuess, guestGuess]);
    return <div ref={mapRef} className="w-full h-full" />;
}

function SummaryPlayerCard({ username, score, isWinner, role }: any) {
    return (
        <div className={`p-10 rounded-[3.5rem] border-4 transition-all relative overflow-hidden ${isWinner ? "bg-primary/20 border-primary shadow-[0_0_80px_rgba(var(--primary-rgb),0.3)]" : "bg-white/5 border-white/10 opacity-50 grayscale"}`}>
            <span className="absolute top-8 right-10 text-[10px] font-black tracking-[0.4em] text-white/20 uppercase">{role}</span>
            <h3 className="text-2xl font-black uppercase tracking-widest text-white/40 mb-3">{username}</h3>
            <div className="text-7xl font-black tracking-tighter tabular-nums text-white">{score.toLocaleString("id-ID")}</div>
            {isWinner && (
                <div className="mt-8 flex items-center justify-center gap-3 bg-white text-slate-950 py-2 rounded-xl font-black uppercase tracking-widest text-xs">
                    <Trophy className="w-4 h-4" /> CHAMPION
                </div>
            )}
        </div>
    );
}

const mapStyles: any[] = [];
