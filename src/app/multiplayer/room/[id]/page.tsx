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
    ChevronUp,
    Timer,
    Sparkles,
    Settings,
    X
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getSocket, disconnectSocket } from "@/lib/socket";
import { findStreetView, SPARSE_STREETVIEW_COUNTRIES } from "@/lib/streetview";
import { useToast } from "@/components/Toast";
import Compass from "@/components/Compass";
import { getDynamicRegionCenter } from "@/lib/map-utils";
import { useConfirm } from "@/components/ConfirmModal";
import { getFeedbackMessage } from "@/lib/scoring";
import MusicPlayer from "@/components/MusicPlayer";
import SettingsModal from "@/components/SettingsModal";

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
    const [timeLeft, setTimeLeft] = useState(120);
    const [timerActive, setTimerActive] = useState(false);
    const [hint, setHint] = useState<string | null>(null);
    const [loadingHint, setLoadingHint] = useState(false);
    const [hintsEnabled, setHintsEnabled] = useState<boolean>(() => {
        if (typeof window !== "undefined") {
            const saved = localStorage.getItem("game_hints_enabled");
            return saved !== null ? saved === "true" : true;
        }
        return true;
    });
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [streetViewReady, setStreetViewReady] = useState(false);
    const [myGameId, setMyGameId] = useState<string | null>(null);
    const [hintUsedInRound, setHintUsedInRound] = useState(false);
    const mapRef = useRef<any>(null);
    const markerRef = useRef<any>(null);

    const streetviewRef = useRef<HTMLDivElement>(null);


    const guessMapCallback = useCallback((node: HTMLDivElement | null) => {
        if (node && window.google && googleReady) {
            if (mapRef.current) return;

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

                if (markerRef.current) {
                    markerRef.current.setPosition(clickPos);
                    if (markerRef.current.getMap() !== map) markerRef.current.setMap(map);
                } else {
                    markerRef.current = new window.google.maps.Marker({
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
                }
                setGuessMarker(markerRef.current);
            });

            mapRef.current = map;
            setGuessMap(map);
        } else if (!node) {
            mapRef.current = null;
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
        if (id && id !== "undefined") init();

        const handleSettings = (e: any) => {
            if (e.detail.hintsEnabled !== undefined) {
                setHintsEnabled(e.detail.hintsEnabled);
            }
        };
        window.addEventListener("settings-changed", handleSettings);

        return () => {
            disconnectSocket();
            window.removeEventListener("settings-changed", handleSettings);
        };
    }, [id]);

    useEffect(() => {
        if (streetViewReady && hintsEnabled && !hint && !loadingHint && gameStarted && !result && !summary) {
            fetchHint();
        }
    }, [streetViewReady, hintsEnabled, gameStarted, roundInfo?.number, roundInfo?.location, result, summary]);

    const init = async () => {
        if (!id || id === "undefined") return;
        try {
            const token = localStorage.getItem("token");
            if (!token) throw new Error("Authentication required");

            const res = await fetch(`/api/multiplayer/room/${id}`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            let user = JSON.parse(localStorage.getItem("user") || "{}");
            let amHost = data.room.host_id === user.id;
            const myGame = amHost ? data.host.game : data.guest?.game;

            if (data.room.status === "finished" || (myGame && myGame.status === "finished")) {
                const hostScore = data.host.game?.total_score || 0;
                const guestScore = data.guest?.game?.total_score || 0;
                const winner = hostScore > guestScore
                    ? data.room.host_username
                    : (guestScore > hostScore ? data.room.guest_username : "Seri!");

                setSummary({
                    winner,
                    host: { username: data.room.host_username, total_score: hostScore, rounds: data.host.rounds },
                    guest: { username: data.room.guest_username, total_score: guestScore, rounds: data.guest?.rounds || [] }
                });
                setRoom(data.room);
                setMyRole(amHost ? "host" : "guest");
                setIsHost(amHost);
                setLoading(false);
                return;
            }

            setRoom(data.room);

            if (data.room.hints_enabled !== undefined) {
                const dbEnabled = data.room.hints_enabled === 1 || data.room.hints_enabled === true;
                if (dbEnabled) setHintsEnabled(true);
            }

            user = JSON.parse(localStorage.getItem("user") || "{}");
            amHost = data.room.host_id === user.id;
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
                if (otherPlayer?.ready) {
                }
            });

            s.on("player-status", (statusData: any) => {
                setPlayers(prev => prev.map(p =>
                    p.role === statusData.role ? { ...p, ready: statusData.ready } : p
                ));
                const user = JSON.parse(localStorage.getItem("user") || "{}");
                const amHost = data.room.host_id === user.id;
                const myR = amHost ? "host" : "guest";
                if (statusData.role === myR) {
                    setIsReady(statusData.ready);
                }
            });

            s.on("game-start", (startData: any) => {
                setGameStarted(true);
                setShowPlayers(false);
                const loc = { lat: parseFloat(startData.location.lat), lng: parseFloat(startData.location.lng) };
                setRoundInfo({ number: startData.round, total: startData.total_rounds, score: startData.totalScore || 0, location: loc });
                setConfirmedCount(startData.confirmedCount || 0);
                loadGoogleMaps(loc);

                setTimeLeft(startData.timeLeft || 120);
                setTimerActive(true);


                if (startData.gameId) {
                    setMyGameId(startData.gameId);
                } else {
                    const myGame = amHost ? data.host.game : data.guest?.game;
                    if (myGame) {
                        setMyGameId(myGame.id);
                        if (myGame.current_hint) setHint(myGame.current_hint);
                        if (myGame.hint_used) setHintUsedInRound(myGame.hint_used === 1 || myGame.hint_used === true);
                    }
                }
            });

            s.on("room-relocated", (data: any) => {
                const newLoc = { lat: parseFloat(data.location.lat), lng: parseFloat(data.location.lng) };
                setRoundInfo((prev: any) => ({
                    ...prev,
                    location: newLoc
                }));
                if (panorama && window.google) {
                    panorama.setPosition(newLoc);
                    const newCountryIso = (newLoc as any).countryIso;
                    const newStrict = newCountryIso ? !SPARSE_STREETVIEW_COUNTRIES.has(newCountryIso.toUpperCase()) : true;
                    findStreetView(panorama, newLoc, window.google, newStrict, () => {
                        setStreetViewReady(true);
                    });
                }
            });

            s.on("opponent-guessed", (data: any) => {
                setConfirmedCount(data.guessCount || 1);
            });

            s.on("round-result", (resultData: any) => {
                setResult(resultData);
                const user = JSON.parse(localStorage.getItem("user") || "{}");
                setRoundInfo((prev: any) => ({
                    ...prev,
                    score: resultData.host.username === user.username ? resultData.host.total_score : resultData.guest.total_score
                }));
                setConfirmedCount(0);
                setSubmitting(false);
                if (resultData.game_over) {
                    setSummary(resultData.final);
                } else {
                    setTimeLeft(resultData.timeLeft || 120);
                }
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
            script.src = `https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&loading=async&callback=initMap`;
            (window as any).initMap = () => setGoogleReady(true);
            script.async = true;
            script.defer = true;
            document.head.appendChild(script);
        } else {
            setGoogleReady(true);
        }
    };

    useEffect(() => {
        if (googleReady && gameStarted && roundInfo?.location && !panorama && streetviewRef.current) {
            initGameUI(roundInfo.location);
        }
    }, [googleReady, gameStarted, roundInfo?.location, panorama, streetviewRef.current]);

    const initGameUI = (location: any) => {
        const pos = { lat: parseFloat(location.lat), lng: parseFloat(location.lng) };
        if (streetviewRef.current) {
            const pano = new window.google.maps.StreetViewPanorama(streetviewRef.current, {
                position: pos,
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
            setStreetViewReady(false);
            const countryIso = (room as any)?.selected_location?.countryIso || (roundInfo as any)?.location?.countryIso;
            const panoId = (room as any)?.selected_location?.pano_id || (roundInfo as any)?.location?.pano_id;
            const isBroadScope = ["global", "continent", "subcontinent"].includes(room?.region_type);
            const strict = isBroadScope || (countryIso ? !SPARSE_STREETVIEW_COUNTRIES.has(countryIso.toUpperCase()) : true);

            findStreetView(pano, pos, window.google, strict, async (finalPos: any) => {
                if (Math.abs(finalPos.lat - pos.lat) > 0.0001 || Math.abs(finalPos.lng - pos.lng) > 0.0001) {
                    socket.emit("player-relocate", { location: finalPos });
                }
                setStreetViewReady(true);
            }, panoId);
        }
    };

    const handleReady = () => {
        if (socket) {
            socket.emit("player-ready");
            setIsReady(true);
        }
    };

    const handleToggleHints = () => {
        const newState = !hintsEnabled;
        setHintsEnabled(newState);
        localStorage.setItem("game_hints_enabled", String(newState));
        showToast(`Pemandu ${newState ? "Diaktifkan" : "Dinonaktifkan"}`, "info");
    };

    const handleConfirmGuess = () => {
        if (!guessMarker || submitting || !socket) return;
        setSubmitting(true);
        setConfirmedCount(prev => Math.min(prev + 1, players.length));
        const pos = { lat: guessMarker.getPosition().lat(), lng: guessMarker.getPosition().lng() };
        socket.emit("submit-guess", { ...pos, hintUsed: hintUsedInRound });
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
        let timer: any;
        if (timerActive && timeLeft > 0 && !result && !summary) {
            timer = setInterval(() => {
                setTimeLeft(prev => prev - 1);
            }, 1000);
        } else if (timeLeft === 0 && timerActive && !result && !summary) {
            handleAutoConfirm();
        }
        return () => clearInterval(timer);
    }, [timerActive, timeLeft, result, summary]);

    const handleAutoConfirm = () => {
        setTimerActive(false);
        if (guessMarker) {
            handleConfirmGuess();
        } else {
            if (socket) {

                socket.emit("submit-guess", { lat: null, lng: null });
                setSubmitting(true);
            }
        }
    };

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
        if (!id || id === "undefined") return;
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
        setGuessMarker((prev: any) => {
            if (prev) prev.setMap(null);
            if (markerRef.current) markerRef.current.setMap(null);
            markerRef.current = null;
            return null;
        });
        setSubmitting(false);
        setConfirmedCount(0);
        setHint(null);
        setHintUsedInRound(false);

        setTimeLeft(120);
        setTimerActive(true);

        if (panorama && window.google) {
            setStreetViewReady(false);
            const nextCountryIso = (nextLoc as any).countryIso;
            const nextStrict = nextCountryIso ? !SPARSE_STREETVIEW_COUNTRIES.has(nextCountryIso.toUpperCase()) : true;
            findStreetView(panorama, nextLoc, window.google, nextStrict, (finalPos: any) => {

                setStreetViewReady(true);
            });
        }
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

    const handleRemoveAI = () => {
        socket?.emit("remove-ai-player");
    };

    const fetchHint = async () => {
        if (!myGameId || myGameId === "undefined" || !roundInfo?.location || loadingHint) return;
        setLoadingHint(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/ai/hint", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    location: { name: "Multiplayer Location", ...roundInfo.location },
                    roomId: id,
                    region: room ? { type: room.region_type, value: room.region_value } : undefined
                })
            });
            const data = await res.json();
            if (data.hint) {
                setHint(data.hint);
                setHintUsedInRound(true);
                if (myGameId) {
                    const token2 = localStorage.getItem("token");
                    await fetch(`/api/game/${myGameId}`, {
                        method: "PATCH",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${token2}`
                        },
                        body: JSON.stringify({ currentHint: data.hint, hintUsed: true })
                    });
                }
            }
        } catch (err) {
            console.error("Hint error:", err);
            showToast("Gagal memanggil Pemandu.", "error");
        } finally {
            setLoadingHint(false);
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
                <div className="absolute inset-0 z-[110] bg-[#020617] flex items-center justify-center p-6 overflow-y-auto pt-28">
                    <div className="max-w-4xl w-full space-y-12 pt-28 pb-10">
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
                                <p className="text-xl font-black uppercase tracking-widest text-emerald-400">Pemain Bergabung</p>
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
                                                        ready={p.ready}
                                                    />
                                                ))}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>

                                {isHost && players.length < 2 && (
                                    <button
                                        onClick={() => socket?.emit("add-ai-player")}
                                        className="mt-4 px-6 py-3 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500 hover:text-white transition-all text-sm font-bold uppercase tracking-widest mx-auto flex items-center gap-2"
                                    >
                                        <Sparkles className="w-4 h-4" />
                                        Tambah AI
                                    </button>
                                )}

                                {isHost && players.find(p => p.username === "AI") && (
                                    <button
                                        onClick={handleRemoveAI}
                                        className="mt-4 px-6 py-3 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500 hover:text-white transition-all text-sm font-bold uppercase tracking-widest mx-auto flex items-center gap-2"
                                    >
                                        <X className="w-4 h-4" />
                                        Hapus AI
                                    </button>
                                )}
                            </div>


                            <div className="flex flex-col items-center gap-4 bg-white/5 border border-white/10 p-6 rounded-[2rem]">
                                <div className="flex items-center gap-3">
                                    <Sparkles className={`w-5 h-5 ${hintsEnabled ? "text-emerald-400" : "text-slate-500"}`} />
                                    <span className="text-sm font-black uppercase tracking-widest text-white">Pemandu</span>
                                </div>
                                <div className="flex items-center gap-4">
                                    <span className={`text-[10px] font-bold ${!hintsEnabled ? "text-white" : "text-slate-500"}`}>MATI</span>
                                    <button
                                        onClick={handleToggleHints}
                                        className={`w-12 h-6 shrink-0 rounded-full p-1 relative transition-colors ${hintsEnabled ? "bg-emerald-500" : "bg-slate-700"}`}
                                    >
                                        <motion.div
                                            animate={{ x: hintsEnabled ? 24 : 0 }}
                                            transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                            className="w-4 h-4 bg-white rounded-full shadow-sm"
                                        />
                                    </button>
                                    <span className={`text-[10px] font-bold ${hintsEnabled ? "text-white" : "text-slate-500"}`}>AKTIF</span>
                                </div>
                                <p className="text-[10px] text-slate-500 font-medium text-center">
                                    {hintsEnabled
                                        ? "Anda akan melihat Pemandu (Penalti skor 30%)."
                                        : "Pemandu dinonaktifkan."}
                                </p>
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

                            {isHost && isReady && players.find(p => p.role === "guest")?.ready && (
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
                        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-[70] w-full max-w-4xl px-6 pointer-events-none">
                            <div className="flex items-center justify-between gap-4">
                                <HUDCard label="Ronde" value={`${roundInfo?.number || 1} / ${roundInfo?.total || 5}`} icon={<NavIcon className="w-4 h-4" />} />
                                <div className="flex flex-col items-center gap-2">
                                    <div className="bg-emerald-500/90 backdrop-blur-md px-10 py-4 rounded-3xl border border-white/20 shadow-2xl pointer-events-auto">
                                        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60 mb-1 text-center">Total Skor</div>
                                        <div className="text-3xl font-black tracking-tighter text-white tabular-nums text-center">
                                            {(roundInfo?.score || 0).toLocaleString("id-ID")}
                                        </div>
                                    </div>
                                    <AnimatePresence>
                                        <div className="flex flex-col items-center gap-2">
                                            {timerActive && (
                                                <motion.div
                                                    initial={{ scale: 0.8, opacity: 0 }}
                                                    animate={{ scale: 1, opacity: 1 }}
                                                    className={`flex items-center gap-2 px-4 py-2 rounded-full border backdrop-blur-md pointer-events-auto ${timeLeft <= 10 ? "bg-red-500/80 border-red-400 animate-pulse text-white" : "bg-black/60 border-white/20 text-white"
                                                        }`}
                                                >
                                                    <Timer className="w-4 h-4" />
                                                    <span className="text-sm font-black tabular-nums">
                                                        {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
                                                    </span>
                                                </motion.div>
                                            )}

                                            <motion.div
                                                initial={{ opacity: 0, y: -10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 ${confirmedCount === players.length ? "bg-emerald-500 text-slate-950" : "bg-blue-500 text-white"
                                                    }`}
                                            >
                                                <CheckCircle2 className="w-3 h-3" />
                                                {confirmedCount}/{players.length} Selesai
                                            </motion.div>
                                        </div>
                                    </AnimatePresence>
                                </div>
                                <HUDCard
                                    label="Pemain"
                                    value={`${players.length} Peserta`}
                                    icon={<Users className="w-4 h-4 text-emerald-400" />}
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

                    <div ref={streetviewRef} className={`flex-1 w-full h-full relative z-0 transition-opacity duration-1000 ${streetViewReady ? "opacity-100" : "opacity-0"}`} />

                    {!streetViewReady && (
                        <div className="absolute inset-0 z-[45] bg-[#020617] flex items-center justify-center">
                            <div className="flex flex-col items-center gap-6">
                                <div className="relative">
                                    <Loader2 className="w-16 h-16 text-emerald-400 animate-spin" />
                                    <div className="absolute inset-0 blur-2xl bg-emerald-500/20 animate-pulse" />
                                </div>
                                <div className="space-y-2 text-center">
                                    <h2 className="text-2xl font-black text-white tracking-tighter uppercase italic">Mencari Jalan...</h2>
                                    <p className="text-slate-500 font-medium text-sm animate-pulse">Memindahkan Anda ke titik Street View aktif</p>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="absolute right-6 top-48 z-50">
                        <Compass heading={heading} />
                    </div>

                    <AnimatePresence>
                        {hintsEnabled && (hint || loadingHint) && !result && !summary && gameStarted && (
                            <motion.div
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20 }}
                                className="absolute left-6 top-56 z-50 max-w-sm"
                            >
                                <div className="bg-black/60 backdrop-blur-xl p-6 rounded-[2.5rem] border border-white/10 shadow-2xl relative overflow-hidden group">
                                    <div className="absolute top-0 right-0 p-4 opacity-20">
                                        {loadingHint ? <Loader2 className="w-8 h-8 animate-spin text-emerald-400" /> : <Sparkles className="w-8 h-8 text-emerald-400" />}
                                    </div>
                                    <div className="flex items-center gap-3 mb-3">
                                        <div className="p-2 bg-emerald-500/10 rounded-xl">
                                            <Sparkles className="w-4 h-4 text-emerald-400" />
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400">Pemandu</span>
                                    </div>
                                    <p className={`text-sm font-medium leading-relaxed ${loadingHint ? "text-slate-500 animate-pulse" : "text-white/90"}`}>
                                        {loadingHint ? "Sedang mencari petunjuk..." : `"${hint}"`}
                                    </p>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <motion.div
                        initial={{ y: 200, opacity: 0 }}
                        animate={(!result && !summary && gameStarted) ? { y: 0, opacity: 1, pointerEvents: "auto" } : { y: 200, opacity: 0, pointerEvents: "none" }}
                        className={`absolute right-6 bottom-6 z-50 transition-all duration-500 ${mapExpanded ? "w-[400px] h-[300px] md:w-[600px] md:h-[450px]" : "w-[300px] h-[200px]"}`}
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
                                    className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${guessMarker ? "bg-emerald-500 text-slate-950" : "bg-black/60 text-white/30"}`}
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
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 z-[100] bg-black/80 backdrop-blur-xl flex flex-col md:flex-row"
                            >
                                <div className="w-full md:w-[450px] pt-28 p-10 flex flex-col justify-between border-r border-white/5 bg-black/40 relative overflow-y-auto custom-scrollbar">
                                    <div className="space-y-8">
                                        <div className="space-y-4">
                                            <div className="w-14 h-14 bg-emerald-500/20 rounded-2xl flex items-center justify-center border border-emerald-500/30">
                                                <Trophy className="w-8 h-8 text-emerald-400" />
                                            </div>
                                            <div>
                                                <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-white/40 mb-2">Hasil Ronde {result.round}</h2>
                                                <p className="text-2xl font-black tracking-tight leading-tight text-white">{result.actual.name}, {result.actual.country}</p>
                                                <p className="mt-2 text-xl font-black italic tracking-tighter text-white uppercase">
                                                    {getFeedbackMessage(result[myRole].score, 5000, hintUsedInRound).message}
                                                </p>
                                            </div>
                                            {hint && (
                                                <div className="space-y-1">
                                                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Pemandu</p>
                                                    <p className="text-sm font-medium leading-relaxed text-white/90 italic">
                                                        "{hint}"
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-4">
                                            <div className="grid grid-cols-2 gap-3">
                                                <ResultStatCard
                                                    label="Jarak Anda"
                                                    value={result[myRole].distance_km === null ? "-" : `${result[myRole].distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`}
                                                />
                                                <ResultStatCard
                                                    label="Skor Ronde"
                                                    value={result[myRole].score === 0 ? "0" : `+${result[myRole].score.toLocaleString("id-ID")}`}
                                                    color="emerald"
                                                />
                                            </div>

                                            <div className="h-px bg-white/10 my-2" />

                                            <ResultStatCard
                                                label={`${players.find(p => p.username !== JSON.parse(localStorage.getItem("user") || "{}").username)?.username}`}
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

                                <div className="flex-1 relative bg-slate-900 overflow-hidden">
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
                        )}
                    </AnimatePresence>

                    {gameStarted && !result && !summary && (
                        <div className="absolute left-6 bottom-6 flex flex-col gap-4 z-[60]">
                            <button
                                onClick={() => setSettingsOpen(true)}
                                className="w-14 h-14 bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl flex items-center justify-center text-white/40 hover:text-white hover:scale-110 active:scale-95 transition-all shadow-xl"
                                title="Pengaturan"
                            >
                                <Settings className="w-6 h-6" />
                            </button>
                        </div>
                    )}
                </>
            )}

            <AnimatePresence>
                {summary && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 z-[110] bg-[#020617] flex flex-col items-center p-6 overflow-y-auto"
                    >
                        <div className="max-w-5xl w-full text-center space-y-12 py-12 flex flex-col items-center">
                            <motion.div
                                initial={{ scale: 0.5, y: 20 }}
                                animate={{ scale: 1, y: 0 }}
                                transition={{ type: "spring", damping: 15 }}
                            >
                                <Trophy className="w-32 h-32 text-yellow-500 mx-auto drop-shadow-[0_0_30px_rgba(234,179,8,0.3)]" />
                            </motion.div>
                            <div className="space-y-4">
                                <h2 className="text-7xl font-black tracking-tighter uppercase italic drop-shadow-[0_0_30px_rgba(255,255,255,0.1)]">Game Selesai!</h2>

                                <p className="text-2xl font-black text-emerald-400 uppercase tracking-[0.5em]">Pemenang: {summary.winner}</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
                                <SummaryPlayerCard
                                    username={summary.host.username}
                                    score={summary.host.total_score}
                                    isWinner={summary.winner === summary.host.username}
                                    role="host"
                                    rounds={summary.host.rounds}
                                />
                                <SummaryPlayerCard
                                    username={summary.guest.username}
                                    score={summary.guest.total_score}
                                    isWinner={summary.winner === summary.guest.username}
                                    role="guest"
                                    rounds={summary.guest.rounds}
                                />
                            </div>

                            <div className="flex justify-center pt-8">
                                <button
                                    onClick={() => window.location.href = "/multiplayer"}
                                    className="bg-emerald-500 text-slate-950 px-12 py-5 rounded-[2rem] font-black text-xl flex items-center gap-4 transition-all shadow-2xl shadow-emerald-500/30 hover:scale-105 active:scale-95"
                                >
                                    KEMBALI KE LOBBY
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
            <MusicPlayer playing={!result && !summary} />
        </div>
    );
}

const PlayerLobbyCard = ({ username, role, isMe, ready }: any) => (
    <div className={`p-6 rounded-3xl border transition-all ${ready ? "bg-emerald-500/10 border-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.1)]" : "bg-white/5 border-white/10"}`}>
        <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-black text-xl ${ready ? "bg-emerald-500 text-slate-950" : "bg-white/10 text-white"}`}>
                    {username[0].toUpperCase()}
                </div>
                <div className="text-left">
                    <p className="font-black text-white flex items-center gap-2 tracking-tight">
                        {username} {isMe && <span className="text-emerald-400 text-[10px] font-black uppercase tracking-widest">(Anda)</span>}
                    </p>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{role}</p>
                </div>
            </div>
            {ready && <CheckCircle2 className="w-6 h-6 text-emerald-500" />}
        </div>
    </div>
);

const HUDCard = ({ label, value, icon, onClick, clickable }: any) => (
    <div
        onClick={onClick}
        className={`bg-black/80 backdrop-blur-md px-8 py-4 rounded-3xl border border-white/10 shadow-2xl pointer-events-auto transition-all ${clickable ? "cursor-pointer hover:bg-black/90 hover:scale-105 active:scale-95 border-primary/20" : ""}`}
    >
        <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center border border-white/5">
                {icon}
            </div>
            <div className="text-left">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-0.5">{label}</div>
                <div className="text-lg font-black tracking-tight text-white">{value}</div>
            </div>
        </div>
    </div>
);

const ResultStatCard = ({ label, value, color = "primary", subtext }: any) => (
    <div className="bg-white/5 border border-white/10 p-5 rounded-2xl text-left">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mb-2">{label}</p>
        <div className="flex items-baseline gap-2">
            <p className={`text-2xl font-black tracking-tighter ${color === "primary" ? "text-emerald-400" : color === "emerald" ? "text-emerald-400" : "text-white"}`}>{value}</p>
            {subtext && <span className="text-xs font-bold text-white/30 tracking-tight">{subtext}</span>}
        </div>
    </div>
);

const MapLegend = ({ label, color }: any) => (
    <div className="bg-black/60 backdrop-blur-md border border-white/10 px-4 py-2 rounded-xl flex items-center gap-3">
        <div className="w-3 h-3 rounded-full shadow-[0_0_10px_rgba(0,0,0,0.5)]" style={{ backgroundColor: color }} />
        <span className="text-[10px] font-black uppercase tracking-widest text-white/80">{label}</span>
    </div>
);

const MultiplayerResultMap = ({ actual, hostGuess, guestGuess, hostName, guestName }: any) => {
    const mapRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (mapRef.current && window.google) {
            const center = {
                lat: (actual.lat + (hostGuess?.lat || actual.lat) + (guestGuess?.lat || actual.lat)) / 3,
                lng: (actual.lng + (hostGuess?.lng || actual.lng) + (guestGuess?.lng || actual.lng)) / 3
            };
            const map = new window.google.maps.Map(mapRef.current, {
                center,
                zoom: 4,
                mapTypeId: 'roadmap',
                disableDefaultUI: true,
                styles: mapStyles
            });

            new window.google.maps.Marker({
                position: actual,
                map,
                icon: {
                    path: window.google.maps.SymbolPath.CIRCLE,
                    scale: 12,
                    fillColor: '#10b981',
                    fillOpacity: 1,
                    strokeColor: '#ffffff',
                    strokeWeight: 4
                }
            });

            const hasHostGuess = hostGuess && typeof hostGuess.lat === 'number';
            if (hasHostGuess) {
                new window.google.maps.Marker({
                    position: hostGuess,
                    map,
                    label: { text: hostName[0].toUpperCase(), color: 'white', fontWeight: '900' },
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 10,
                        fillColor: '#6366f1',
                        fillOpacity: 1,
                        strokeColor: '#ffffff',
                        strokeWeight: 2
                    }
                });
                new window.google.maps.Polyline({
                    path: [actual, hostGuess],
                    map,
                    strokeColor: '#6366f1',
                    strokeOpacity: 0.6,
                    strokeWeight: 3,
                    icons: [{ icon: { path: 'M 0,-1 1,1 -1,1 z', fillOpacity: 0.5, scale: 3 }, offset: '50%' }]
                });
            }

            const hasGuestGuess = guestGuess && typeof guestGuess.lat === 'number';
            if (hasGuestGuess) {
                new window.google.maps.Marker({
                    position: guestGuess,
                    map,
                    label: { text: guestName[0].toUpperCase(), color: 'white', fontWeight: '900' },
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 10,
                        fillColor: '#f59e0b',
                        fillOpacity: 1,
                        strokeColor: '#ffffff',
                        strokeWeight: 2
                    }
                });
                new window.google.maps.Polyline({
                    path: [actual, guestGuess],
                    map,
                    strokeColor: '#f59e0b',
                    strokeOpacity: 0.6,
                    strokeWeight: 3,
                    icons: [{ icon: { path: 'M 0,-1 1,1 -1,1 z', fillOpacity: 0.5, scale: 3 }, offset: '50%' }]
                });
            }

            const bounds = new window.google.maps.LatLngBounds();
            bounds.extend(actual);
            if (hasHostGuess) bounds.extend(hostGuess);
            if (hasGuestGuess) bounds.extend(guestGuess);
            map.fitBounds(bounds, 80);
        }
    }, [actual, hostGuess, guestGuess, hostName, guestName]);

    return <div ref={mapRef} className="w-full h-full" />;
};

const SummaryPlayerCard = ({ username, score, isWinner, role, rounds }: any) => (
    <div className={`p-10 rounded-[3rem] border transition-all relative overflow-hidden flex flex-col items-center gap-6 ${isWinner ? "bg-emerald-500/10 border-emerald-500/30 shadow-[0_0_50px_rgba(16,185,129,0.1)]" : "bg-white/5 border-white/10"}`}>
        {isWinner && <div className="absolute top-0 inset-x-0 h-1 bg-emerald-500" />}
        <div className={`w-24 h-24 rounded-3xl flex items-center justify-center font-black text-4xl shadow-2xl ${isWinner ? "bg-emerald-500 text-slate-950" : "bg-white/10 text-white"}`}>
            {username[0].toUpperCase()}
        </div>
        <div className="space-y-1">
            <h3 className="text-3xl font-black text-white tracking-tighter">{username}</h3>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">{role}</p>
        </div>
        <div className="space-y-1">
            <p className={`text-6xl font-black drop-shadow-2xl ${isWinner ? "text-emerald-400" : "text-white"}`}>{score.toLocaleString("id-ID")}</p>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Poin Terkumpul</p>
        </div>
        <div className="w-full pt-6 space-y-3">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-600 text-left border-b border-white/5 pb-2">Detail Ronde</p>
            {rounds.map((r: any, i: number) => (
                <div key={i} className="flex justify-between items-center text-xs font-bold">
                    <span className="text-slate-500 uppercase tracking-tighter">Round {i + 1}</span>
                    <span className={r.score > 4000 ? "text-emerald-400" : "text-white"}>{r.score.toLocaleString("id-ID")} pts</span>
                </div>
            ))}
        </div>
    </div>
);

const mapStyles: any[] = [];

