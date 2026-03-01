"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { findStreetView, SPARSE_STREETVIEW_COUNTRIES } from "@/lib/streetview";
import {
    Loader2,
    MapPin,
    Flag,
    Trophy,
    History,
    Play,
    ArrowRight,
    Maximize2,
    Minimize2,
    Navigation as NavIcon,
    Timer,
    Sparkles,
    CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/components/Toast";
import Compass from "@/components/Compass";
import { getDynamicRegionCenter } from "@/lib/map-utils";
import { getFeedbackMessage } from "@/lib/scoring";
import MusicPlayer from "@/components/MusicPlayer";
import SettingsModal from "@/components/SettingsModal";
import { Settings } from "lucide-react";

declare global {
    interface Window {
        google: any;
    }
}

interface GameRound {
    round: number;
    score: number;
    distance_km: number | null;
    actual: { lat: number; lng: number; name: string; country: string };
    guess: { lat: number; lng: number };
    total_score: number;
    is_finished: boolean;
    next_location: { lat: number; lng: number; countryIso?: string } | null;
}

export default function GamePage() {
    const { id } = useParams();

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            window.location.href = "/";
        }
    }, []);

    const [game, setGame] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [googleReady, setGoogleReady] = useState(false);
    const { showToast } = useToast();
    const [roundInfo, setRoundInfo] = useState<any>(null);

    const [panorama, setPanorama] = useState<any>(null);
    const [guessMap, setGuessMap] = useState<any>(null);
    const [guessMarker, setGuessMarker] = useState<any>(null);

    const [result, setResult] = useState<GameRound | null>(null);
    const [summary, setSummary] = useState<any>(null);

    const [submitting, setSubmitting] = useState(false);
    const [mapExpanded, setMapExpanded] = useState(false);
    const [heading, setHeading] = useState(0);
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

    const streetviewRef = useRef<HTMLDivElement>(null);
    const resultMapRef = useRef<HTMLDivElement>(null);

    const [hintUsedInRound, setHintUsedInRound] = useState(false);
    const mapRef = useRef<any>(null);
    const markerRef = useRef<any>(null);

    useEffect(() => {
        if (id) loadGame();

        const handleSettings = (e: any) => {
            if (e.detail.hintsEnabled !== undefined) {
                setHintsEnabled(e.detail.hintsEnabled);
            }
        };
        window.addEventListener("settings-changed", handleSettings);
        return () => window.removeEventListener("settings-changed", handleSettings);
    }, [id]);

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

    useEffect(() => {
        if (streetViewReady && hintsEnabled && !hint && !loadingHint && game?.status === "active" && !result && !summary) {
            fetchHint();
        }
    }, [streetViewReady, hintsEnabled, game?.status, roundInfo?.number, roundInfo?.location, result, summary]);

    useEffect(() => {
        if (roundInfo?.number && !loading && !hint) {
        }
    }, [roundInfo?.number]);

    const pauseTimer = async (currentTotal: number) => {
        if (!id || game?.status !== "active") return;
        try {
            const token = localStorage.getItem("token");
            if (!id) return;
            await fetch(`/api/game/${id}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ timeLeft: currentTotal })
            });
        } catch (err) {
            console.error("Failed to pause timer:", err);
        }
    };

    useEffect(() => {
        const handleUnload = () => {
            if (timerActive && timeLeft > 0) {
                const data = JSON.stringify({ timeLeft });
                const token = localStorage.getItem("token");
                const blob = new Blob([data], { type: 'application/json' });
                navigator.sendBeacon(`/api/game/${id}/pause`, blob);
            }
        };

        window.addEventListener("beforeunload", handleUnload);
        return () => {
            window.removeEventListener("beforeunload", handleUnload);
            if (timerActive && timeLeft > 0) {
                pauseTimer(timeLeft);
            }
        };
    }, [id, timerActive, timeLeft]);

    const confirmWithPos = async (pos: { lat: number, lng: number }) => {
        if (!id) return;
        setSubmitting(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`/api/game/${id}/guess`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    guess_lat: pos.lat,
                    guess_lng: pos.lng,
                    hint_used: hintUsedInRound
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            setResult(data);
            setRoundInfo((prev: any) => ({ ...prev, score: data.total_score }));
        } catch (err: any) {
            showToast(err.message, "error");
        } finally {
            setSubmitting(false);
        }
    };

    const handleAutoConfirm = () => {
        setTimerActive(false);
        if (guessMarker) {
            handleConfirmGuess();
        } else {

            confirmWithPos({ lat: null as any, lng: null as any });
        }
    };

    const fetchHint = async () => {
        if (!id || !roundInfo?.location || loadingHint) return;
        setLoadingHint(true);
        setHintUsedInRound(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/ai/hint", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    location: roundInfo.location,
                    region: game ? { type: game.region_type, value: game.region_value } : undefined
                })
            });

            const data = await res.json();
            if (data.hint) {
                setHint(data.hint);

                const token2 = localStorage.getItem("token");
                if (!id) return;
                await fetch(`/api/game/${id}`, {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token2}`
                    },
                    body: JSON.stringify({ currentHint: data.hint, hintUsed: true })
                });
            }
        } catch (err) {
            console.error("Hint error:", err);
            showToast("Gagal memanggil Pemandu.", "error");
        } finally {
            setLoadingHint(false);
        }
    };

    const loadGame = async () => {
        if (!id) return;
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`/api/game/${id}`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            setGame(data.game);

            if (data.game.status === "finished") {
                setSummary(data);
                setLoading(false);
                return;
            }

            const currentRound = data.rounds.length + 1;
            const currentLocation = data.game.locations[data.rounds.length];

            setRoundInfo({
                number: currentRound,
                total: data.game.total_rounds,
                score: data.game.total_score,
                location: currentLocation
            });

            if (data.game.hints_enabled !== undefined) {
                const dbEnabled = data.game.hints_enabled === 1 || data.game.hints_enabled === true;
                if (dbEnabled) setHintsEnabled(true);
            }
            if (data.game.current_hint) setHint(data.game.current_hint);
            if (data.game.hint_used) setHintUsedInRound(data.game.hint_used === 1 || data.game.hint_used === true);

            setTimeLeft(data.timeLeft || 120);
            setTimerActive(true);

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

        } catch (err: any) {
            console.error("Load game error:", err);
        } finally {
            setLoading(false);
        }
    };

    const syncLocation = async (newPos: { lat: number, lng: number }) => {
        if (!id) return;
        try {
            const token = localStorage.getItem("token");
            await fetch(`/api/game/${id}/relocate`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ lat: newPos.lat, lng: newPos.lng })
            });
            setRoundInfo((prev: any) => ({
                ...prev,
                location: newPos
            }));
        } catch (err) {
            console.error("Failed to sync relocated position:", err);
        }
    };

    const initUI = (location: any) => {
        if (!location || !streetviewRef.current) return;
        const pos = { lat: parseFloat(location.lat), lng: parseFloat(location.lng) };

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
        const countryIso = roundInfo?.location?.countryIso;
        const strict = countryIso ? !SPARSE_STREETVIEW_COUNTRIES.has(countryIso.toUpperCase()) : true;

        findStreetView(pano, pos, window.google, strict, async (finalPos) => {
            if (Math.abs(finalPos.lat - pos.lat) > 0.0001 || Math.abs(finalPos.lng - pos.lng) > 0.0001) {
                await syncLocation(finalPos);
            }
            setStreetViewReady(true);
        });
    };

    useEffect(() => {
        if (googleReady && !loading && roundInfo?.location && !panorama && streetviewRef.current) {
            initUI(roundInfo.location);
        }
    }, [googleReady, loading, roundInfo?.location, panorama]);


    const handleConfirmGuess = async () => {
        if (!guessMarker || !id) return;

        setSubmitting(true);
        const pos = {
            lat: guessMarker.getPosition().lat(),
            lng: guessMarker.getPosition().lng()
        };
        await confirmWithPos(pos);
    };

    const handleNextRound = () => {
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

        setTimeLeft(120);
        setTimerActive(true);
        setResult(null);
        setHint(null);
        setHintUsedInRound(false);
        setGuessMarker((prev: any) => {
            if (prev) prev.setMap(null);
            if (markerRef.current) markerRef.current.setMap(null);
            markerRef.current = null;
            return null;
        });

        if (panorama && window.google) {
            panorama.setPosition(nextLoc);
            setStreetViewReady(false);
            const nextCountryIso = (nextLoc as any).countryIso;
            const nextStrict = nextCountryIso ? !SPARSE_STREETVIEW_COUNTRIES.has(nextCountryIso.toUpperCase()) : true;
            findStreetView(panorama, nextLoc, window.google, nextStrict, async (finalPos: any) => {
                if (Math.abs(finalPos.lat - nextLoc.lat) > 0.0001 || Math.abs(finalPos.lng - nextLoc.lng) > 0.0001) {
                    await syncLocation(finalPos);
                }
                setStreetViewReady(true);
            });
        }


        const token = localStorage.getItem("token");
        if (id) {
            fetch(`/api/game/${id}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ currentHint: null, hintUsed: false })
            });

            if (guessMap && window.google) {
                getDynamicRegionCenter(
                    game?.region_type || "global",
                    game?.region_value || "global",
                    window.google
                ).then(centerConfig => {
                    guessMap.setCenter({ lat: centerConfig.lat, lng: centerConfig.lng });
                    guessMap.setZoom(centerConfig.zoom);
                });
            }
        };

        const handleShowSummary = async () => {
            if (!id) return;
            setLoading(true);
            try {
                const token = localStorage.getItem("token");
                const res = await fetch(`/api/game/${id}`, {
                    headers: { "Authorization": `Bearer ${token}` }
                });
                const data = await res.json();
                setSummary(data);
                setResult(null);
                setHint(null);
            } catch (err) {
                console.error("Summary load error:", err);
            } finally {
                setLoading(false);
            }
        };

        const guessMapCallback = React.useCallback((node: HTMLDivElement | null) => {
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
                    const pos = { lat: e.latLng.lat(), lng: e.latLng.lng() };

                    if (markerRef.current) {
                        markerRef.current.setPosition(pos);
                        if (markerRef.current.getMap() !== map) markerRef.current.setMap(map);
                    } else {
                        markerRef.current = new window.google.maps.Marker({
                            position: pos,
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
            if (guessMap && window.google && game) {
                getDynamicRegionCenter(game.region_type, game.region_value, window.google).then(centerConfig => {
                    guessMap.setCenter({ lat: centerConfig.lat, lng: centerConfig.lng });
                    guessMap.setZoom(centerConfig.zoom);
                });
            }
        }, [guessMap, game]);

        if (loading && !game) {
            return (
                <div className="h-screen w-full bg-[#020617] flex items-center justify-center">
                    <div className="flex flex-col items-center gap-6">
                        <div className="relative">
                            <Loader2 className="w-16 h-16 text-emerald-400 animate-spin" />
                            <div className="absolute inset-0 blur-2xl bg-emerald-500/20 animate-pulse" />
                        </div>
                        <div className="space-y-2 text-center">
                            <h2 className="text-2xl font-black text-white tracking-tighter uppercase italic">Memuat Game...</h2>
                            <p className="text-slate-500 font-medium text-sm animate-pulse">Menyiapkan StreetView & Peta Pemandu</p>
                        </div>
                    </div>
                </div>
            );
        }

        if (!game) return null;

        return (
            <div className="h-screen w-full bg-[#020617] overflow-hidden relative">
                <div ref={streetviewRef} className={`absolute inset-0 transition-opacity duration-1000 ${streetViewReady ? "opacity-100" : "opacity-0"}`} />

                {!streetViewReady && (
                    <div className="absolute inset-0 z-[100] bg-[#020617] flex items-center justify-center">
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

                <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
                    <Compass heading={heading} />
                </div>

                <div className="absolute top-6 left-6 right-6 flex justify-between items-start z-50 pointer-events-none">
                    <div className="flex gap-4">
                        <HUDCard
                            label="Ronde"
                            value={`${roundInfo?.number || 0} / ${roundInfo?.total || 0}`}
                            icon={<MapPin className="w-5 h-5" />}
                        />
                        <HUDCard
                            label="Skor"
                            value={(roundInfo?.score || 0).toLocaleString("id-ID")}
                            icon={<Trophy className="w-5 h-5" />}
                        />
                    </div>

                    <div className="flex flex-col items-end gap-4 pointer-events-auto">
                        <div className={`bg-black/60 backdrop-blur-xl px-8 py-4 rounded-[2rem] border-2 transition-all shadow-2xl flex items-center gap-4 ${timeLeft <= 10 ? "border-red-500/50 scale-110 animate-pulse" : "border-white/10"}`}>
                            <Timer className={`w-6 h-6 ${timeLeft <= 10 ? "text-red-500" : "text-emerald-400"}`} />
                            <div>
                                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 leading-none mb-1">Waktu Tersisa</div>
                                <div className={`text-3xl font-black tabular-nums tracking-tighter leading-none ${timeLeft <= 10 ? "text-red-500" : "text-white"}`}>
                                    {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, "0")}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <AnimatePresence>
                    {hintsEnabled && (hint || loadingHint) && !result && !summary && (
                        <motion.div
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className="absolute left-6 top-32 z-50 max-w-sm"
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

                <div
                    className={`absolute transition-all duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] z-[55] ${mapExpanded
                        ? "inset-6 rounded-[3rem]"
                        : "bottom-10 right-10 w-[400px] h-[300px] rounded-[2.5rem]"
                        } border-4 border-white/10 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)] overflow-hidden group bg-slate-900`}
                >
                    <div ref={guessMapCallback} className="w-full h-full" />

                    <div className="absolute top-6 right-6 flex flex-col gap-3">
                        <button
                            onClick={() => setMapExpanded(!mapExpanded)}
                            className="w-12 h-12 bg-black/60 backdrop-blur-md rounded-2xl flex items-center justify-center text-white/60 hover:text-white hover:scale-110 active:scale-95 transition-all border border-white/10"
                        >
                            {mapExpanded ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                        </button>
                        {!mapExpanded && (
                            <button
                                onClick={() => {
                                    if (guessMap && window.google) {
                                        getDynamicRegionCenter(game.region_type, game.region_value, window.google).then(c => {
                                            guessMap.setCenter({ lat: c.lat, lng: c.lng });
                                            guessMap.setZoom(c.zoom);
                                        });
                                    }
                                }}
                                className="w-12 h-12 bg-black/60 backdrop-blur-md rounded-2xl flex items-center justify-center text-white/60 hover:text-white hover:scale-110 active:scale-95 transition-all border border-white/10"
                                title="Reset Tampilan"
                            >
                                <NavIcon className="w-5 h-5" />
                            </button>
                        )}
                    </div>

                    <div className="absolute bottom-6 left-6 right-6 flex items-center justify-center pointer-events-none">
                        <button
                            disabled={!guessMarker || submitting}
                            onClick={handleConfirmGuess}
                            className={`pointer-events-auto px-10 py-4 rounded-2xl font-black text-sm uppercase tracking-[0.2em] transition-all flex items-center gap-3 shadow-2xl ${!guessMarker || submitting
                                ? "bg-white/5 text-white/20 border border-white/5 cursor-not-allowed"
                                : "bg-white text-slate-950 hover:bg-emerald-400 hover:scale-105 active:scale-95"
                                }`}
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    Memproses...
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="w-5 h-5" />
                                    KONFIRMASI TEBAKAN
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {!summary && !result && (
                    <div className="absolute left-10 bottom-10 flex flex-col gap-4 z-[60]">
                        <MusicPlayer playing={!result && !summary} />
                        <button
                            onClick={() => setSettingsOpen(true)}
                            className="w-14 h-14 bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl flex items-center justify-center text-white/40 hover:text-white hover:scale-110 active:scale-95 transition-all shadow-xl"
                            title="Pengaturan"
                        >
                            <Settings className="w-6 h-6" />
                        </button>
                        <button
                            onClick={() => window.location.href = "/dashboard"}
                            className="w-14 h-14 bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl flex items-center justify-center text-white/40 hover:text-white hover:bg-red-500/20 hover:border-red-500/30 transition-all shadow-xl"
                            title="Keluar Game"
                        >
                            <History className="w-6 h-6" />
                        </button>
                    </div>
                )}

                <AnimatePresence>
                    {result && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 z-[100] bg-black/80 backdrop-blur-xl flex flex-col md:flex-row"
                        >
                            <div className="w-full md:w-[450px] p-10 flex flex-col justify-between border-r border-white/5 bg-black/40 relative">
                                <div className="space-y-12">
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-12 h-12 bg-emerald-500/10 rounded-2xl flex items-center justify-center border border-emerald-500/20">
                                                <Trophy className="w-6 h-6 text-emerald-400" />
                                            </div>
                                            <div>
                                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">Hasil Ronde {result.round}</h3>
                                                <p className={`text-3xl font-black italic tracking-tighter ${getFeedbackMessage(result.score, 5000, hintUsedInRound).color}`}>
                                                    {getFeedbackMessage(result.score, 5000, hintUsedInRound).message}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="h-px w-full bg-gradient-to-r from-white/10 to-transparent" />
                                    </div>

                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="space-y-1">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Jarak</p>
                                            <p className="text-2xl font-black text-white">{result.distance_km === null ? "-" : result.distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} <span className="text-xs text-slate-500">km</span></p>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-500">Skor Diperoleh</p>
                                            <p className="text-4xl font-black text-emerald-400">{result.score.toLocaleString("id-ID")}</p>
                                        </div>
                                    </div>

                                    {hintsEnabled && hint && (
                                        <div className="space-y-1 bg-emerald-500/5 p-4 rounded-2xl border border-emerald-500/10">
                                            <div className="flex items-center gap-2 mb-1">
                                                <Sparkles className="w-3 h-3 text-emerald-400" />
                                                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-400">Pemandu</p>
                                            </div>
                                            <p className="text-sm font-medium leading-relaxed text-white/90 italic">
                                                "{hint}"
                                            </p>
                                        </div>
                                    )}

                                    <div className="space-y-3 bg-white/5 p-6 rounded-[2rem] border border-white/10">
                                        <div className="flex items-center gap-3 text-slate-400">
                                            <MapPin className="w-4 h-4" />
                                            <span className="text-[10px] font-black uppercase tracking-widest">Lokasi Sebenarnya</span>
                                        </div>
                                        <p className="text-lg font-bold text-white leading-tight">{result.actual.name}</p>
                                        <p className="text-xs font-medium text-slate-500">{result.actual.country}</p>
                                    </div>

                                    {result.score < 1000 && !hintUsedInRound && (
                                        <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl flex items-start gap-3">
                                            <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                            <p className="text-xs font-semibold text-amber-200/80 leading-relaxed">
                                                Tebakan anda kurang tepat. Gunakan fitur <span className="text-amber-400">Pemandu</span> di ronde selanjutnya untuk mencetak skor lebih tinggi!
                                            </p>
                                        </div>
                                    )}
                                </div>

                                <button
                                    onClick={result.is_finished ? handleShowSummary : handleNextRound}
                                    className="w-full bg-white text-slate-950 py-5 rounded-[1.5rem] font-black text-lg flex items-center justify-center gap-3 hover:bg-emerald-400 transition-all shadow-xl active:scale-95 group"
                                >
                                    {result.is_finished ? "LIHAT HASIL AKHIR" : "RONDE SELANJUTNYA"}
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </button>
                            </div>

                            <div className="flex-1 relative bg-slate-900 overflow-hidden">
                                <ResultMap data={result} />
                                <div className="absolute top-6 left-6 flex flex-col gap-2">
                                    <MapLegend label="Titik Asli" color="#10b981" />
                                    <MapLegend label="Tebakan Anda" color="#6366f1" />
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {summary && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="absolute inset-0 z-[110] bg-[#020617] flex flex-col items-center p-6 overflow-y-auto"
                        >
                            <div className="max-w-4xl w-full text-center space-y-12 py-12 flex flex-col items-center">
                                <motion.div
                                    initial={{ scale: 0.5, y: 20 }}
                                    animate={{ scale: 1, y: 0 }}
                                    transition={{ type: "spring", damping: 15 }}
                                >
                                    <Trophy className="w-32 h-32 text-yellow-500 mx-auto drop-shadow-[0_0_30px_rgba(234,179,8,0.3)]" />
                                </motion.div>

                                <div className="space-y-4">
                                    <h2 className="text-7xl font-black tracking-tighter uppercase italic text-white">GAME SELESAI!</h2>
                                    <div className="inline-block px-12 py-4 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                                        <p className="text-3xl font-black text-emerald-400 tracking-tighter uppercase">Total Skor: {summary.game.total_score.toLocaleString("id-ID")}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 max-w-2xl mx-auto">
                                    {summary.rounds.map((r: any) => (
                                        <div key={r.id} className="bg-white/5 border border-white/10 p-6 rounded-[2rem] flex items-center justify-between group hover:bg-white/10 transition-all">
                                            <div className="flex items-center gap-6">
                                                <div className="w-12 h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center font-black text-emerald-400 border border-emerald-500/20">{r.round}</div>
                                                <div className="text-left">
                                                    <h4 className="font-bold text-lg text-white group-hover:text-emerald-400 transition-colors uppercase tracking-tight">{r.location_name || "Lokasi Rahasia"}</h4>
                                                    <p className="text-slate-400 text-sm font-medium">{r.distance_km === null ? "Tidak menebak" : `${r.distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-2xl font-black text-white">{r.score.toLocaleString("id-ID")}</div>
                                                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Poin</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex justify-center pt-8">
                                    <button
                                        onClick={() => window.location.href = "/dashboard"}
                                        className="bg-emerald-500 text-slate-950 px-12 py-5 rounded-[2rem] font-black text-xl flex items-center gap-4 transition-all shadow-2xl shadow-emerald-500/30 hover:scale-105 active:scale-95"
                                    >
                                        KEMBALI KE DASHBOARD
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
            </div >
        );
    }

    function HUDCard({ label, value, icon }: { label: string, value: string, icon: React.ReactNode }) {
        return (
            <div className="bg-black/60 backdrop-blur-xl px-6 py-4 rounded-[2rem] border border-white/10 shadow-2xl flex items-center gap-4 pointer-events-auto transition-all hover:bg-black/80">
                <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center border border-white/10 text-slate-400 shadow-inner">
                    {icon}
                </div>
                <div>
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/30 leading-none mb-1">{label}</div>
                    <div className="text-lg font-black tracking-tighter text-white/95 leading-none">{value}</div>
                </div>
            </div>
        );
    }

    const MapLegend = ({ label, color }: any) => (
        <div className="flex items-center gap-3 bg-black/60 backdrop-blur-xl px-4 py-3 rounded-2xl border border-white/10 shadow-xl">
            <div className="w-3.5 h-3.5 rounded-full shrink-0 shadow-[0_0_15px_rgba(255,255,255,0.2)] ring-2 ring-white/20" style={{ backgroundColor: color }} />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-200">{label}</span>
        </div>
    );

    function ResultMap({ data }: { data: GameRound }) {
        const mapRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            if (mapRef.current && window.google) {
                const map = new window.google.maps.Map(mapRef.current, {
                    zoom: 3,
                    mapTypeId: 'roadmap',
                    disableDefaultUI: true,
                    zoomControl: true,
                    styles: mapStyles
                });

                new window.google.maps.Marker({
                    position: data.actual,
                    map: map,
                    icon: {
                        path: window.google.maps.SymbolPath.CIRCLE,
                        scale: 12,
                        fillColor: '#10b981',
                        fillOpacity: 1,
                        strokeColor: '#fff',
                        strokeWeight: 3
                    }
                });

                const hasGuess = data.guess && typeof data.guess.lat === 'number';

                if (hasGuess) {
                    new window.google.maps.Marker({
                        position: data.guess,
                        map: map,
                        icon: {
                            path: window.google.maps.SymbolPath.CIRCLE,
                            scale: 10,
                            fillColor: '#6366f1',
                            fillOpacity: 1,
                            strokeColor: '#fff',
                            strokeWeight: 3
                        }
                    });
                }

                if (hasGuess) {
                    new window.google.maps.Polyline({
                        path: [data.actual, data.guess],
                        geodesic: true,
                        strokeColor: '#f59e0b',
                        strokeOpacity: 0.9,
                        strokeWeight: 4,
                        map: map
                    });
                }

                const bounds = new window.google.maps.LatLngBounds();
                bounds.extend(data.actual);
                if (hasGuess) bounds.extend(data.guess);
                map.fitBounds(bounds, 120);
            }
        }, [data]);

        return <div ref={mapRef} className="w-full h-full" />;
    }

    const mapStyles: any[] = [];
