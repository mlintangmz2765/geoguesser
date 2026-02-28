"use client";

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { findStreetView } from "@/lib/streetview";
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
    Navigation as NavIcon
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/components/Toast";
import Compass from "@/components/Compass";
import { getDynamicRegionCenter } from "@/lib/map-utils";
import { REGION_SCORING } from "@/lib/scoring";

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
    next_location: { lat: number; lng: number } | null;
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

    const streetviewRef = useRef<HTMLDivElement>(null);
    const resultMapRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        loadGame();
    }, [id]);

    const loadGame = async () => {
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
            const currentLocation = data.rounds.length === 0
                ? data.game.locations[0]
                : data.rounds[data.rounds.length - 1].next_location;

            setRoundInfo({
                number: currentRound,
                total: data.game.total_rounds,
                score: data.game.total_score,
                location: currentLocation
            });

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

        } catch (err: any) {
            setLoading(false);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (googleReady && !loading && roundInfo?.location && !panorama) {
            initUI(roundInfo.location);
        }
    }, [googleReady, loading, roundInfo, panorama]);

    const initUI = (location: any) => {
        if (!location) return;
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


    const guessMapCallback = React.useCallback((node: HTMLDivElement | null) => {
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
                const pos = { lat: e.latLng.lat(), lng: e.latLng.lng() };
                updateMarker(map, pos);
            });

            setGuessMap(map);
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

    const updateMarker = (map: any, pos: any) => {
        if (guessMarker) {
            guessMarker.setPosition(pos);
        } else {
            const marker = new window.google.maps.Marker({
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
            setGuessMarker(marker);
        }
    };

    const handleConfirmGuess = async () => {
        if (!guessMarker || !id) return;

        setSubmitting(true);
        const pos = {
            lat: guessMarker.getPosition().lat(),
            lng: guessMarker.getPosition().lng()
        };

        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`/api/game/${id}/guess`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ guess_lat: pos.lat, guess_lng: pos.lng })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            setResult(data);
            setRoundInfo((prev: any) => ({
                ...prev,
                score: data.total_score
            }));
        } catch (err: any) {
            showToast(err.message, "error");
        } finally {
            setSubmitting(false);
        }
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

        setResult(null);
        if (guessMarker) guessMarker.setMap(null);
        setGuessMarker(null);

        if (panorama && window.google) {
            findStreetView(panorama, nextLoc, window.google);
        }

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
        setLoading(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`/api/game/${id}`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            setSummary(data);
            setResult(null);
        } catch (err) {
            console.error("Summary load error:", err);
        } finally {
            setLoading(false);
        }
    };

    if (loading && !game) {
        return (
            <div className="h-screen bg-black flex flex-col items-center justify-center gap-6">
                <Loader2 className="w-12 h-12 text-primary animate-spin" />
                <span className="text-slate-500 font-black uppercase tracking-widest animate-pulse">Memuat Petualangan...</span>
            </div>
        );
    }

    return (
        <div className="h-screen w-full bg-black relative overflow-hidden flex flex-col">
            {!summary && (
                <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 w-full max-w-4xl px-6 pointer-events-none">
                    <div className="flex items-center justify-between gap-4">
                        <HUDCard label="Ronde" value={`${roundInfo?.number || 1} / ${roundInfo?.total || 5}`} icon={<NavIcon className="w-4 h-4" />} />
                        <div className="bg-primary/90 backdrop-blur-md px-10 py-4 rounded-3xl border border-white/20 shadow-2xl pointer-events-auto">
                            <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/60 mb-1">Total Skor</div>
                            <div className="text-3xl font-black tracking-tighter text-white tabular-nums">
                                {(roundInfo?.score || 0).toLocaleString("id-ID")}
                            </div>
                        </div>
                        <HUDCard label="Region" value={game?.region_value === "global" ? "Dunia" : game?.region_value} icon={<MapPin className="w-4 h-4" />} />
                    </div>
                </div>
            )}

            <div ref={streetviewRef} className="flex-1 w-full h-full grayscale-[0.2] hover:grayscale-0 transition-all duration-700" id="streetview" />

            <div className="absolute right-6 top-24 z-30">
                <Compass heading={heading} />
            </div>

            {!summary && !result && (
                <div className="absolute left-6 bottom-6 flex flex-col gap-4 z-30">
                    <button
                        onClick={() => window.location.href = "/dashboard"}
                        className="w-14 h-14 bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl flex items-center justify-center text-white/60 hover:text-white hover:bg-black/80 transition-all"
                        title="Keluar"
                    >
                        <History className="w-6 h-6" />
                    </button>
                </div>
            )}

            <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={(!summary && !result && game) ? { y: 0, opacity: 1, pointerEvents: "auto" } : { y: 200, opacity: 0, pointerEvents: "none" }}
                className={`absolute right-6 bottom-6 z-30 transition-all duration-500 ease-in-out ${mapExpanded ? "w-[80vw] h-[70vh] md:w-[600px] md:h-[450px]" : "w-[300px] h-[200px]"
                    }`}
            >
                <div className="relative w-full h-full glass rounded-[2.5rem] border border-white/20 overflow-hidden shadow-2xl">
                    <div ref={guessMapCallback} className="w-full h-full" id="guess-map" />

                    <div className="absolute top-4 right-4 flex flex-col gap-2">
                        <button
                            onClick={() => setMapExpanded(!mapExpanded)}
                            className="w-10 h-10 bg-black/60 backdrop-blur-md rounded-xl flex items-center justify-center text-white border border-white/10 hover:bg-primary transition-all shadow-lg"
                        >
                            {mapExpanded ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                        </button>
                    </div>

                    <div className="absolute bottom-4 inset-x-4">
                        <button
                            disabled={!guessMarker || submitting}
                            onClick={handleConfirmGuess}
                            className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-3 shadow-xl ${guessMarker
                                ? "bg-primary text-primary-foreground hover:scale-[1.02] active:scale-95"
                                : "bg-black/60 text-white/30 cursor-not-allowed"
                                }`}
                        >
                            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Flag className="w-5 h-5" />}
                            {guessMarker ? "Konfirmasi Tebakan" : "Pilih di Peta"}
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
                        className="absolute inset-0 z-[100] bg-black/80 backdrop-blur-xl flex items-center justify-center p-6"
                    >
                        <motion.div
                            initial={{ scale: 0.9, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            className="glass max-w-5xl w-full rounded-[3rem] border border-white/20 overflow-hidden flex flex-col md:flex-row shadow-[0_0_100px_rgba(var(--primary-rgb),0.2)]"
                        >
                            <div className="w-full md:w-1/3 p-10 flex flex-col justify-between bg-white/5 order-2 md:order-1">
                                <div className="space-y-6">
                                    <div className="bg-emerald-500/10 w-16 h-16 rounded-2xl flex items-center justify-center border border-emerald-500/20">
                                        <Trophy className="w-8 h-8 text-emerald-400" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-black uppercase tracking-widest text-white/40 mb-1">Hasil Ronde {result.round}</h2>
                                        <p className="text-2xl font-black tracking-tight leading-tight text-white">{result.actual.name}, {result.actual.country}</p>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="p-4 bg-white/5 rounded-2xl border border-white/10">
                                            <div className="text-[10px] font-black text-white/30 uppercase tracking-widest mb-1">Jarak</div>
                                            <div className={`text-2xl font-black ${(result.distance_km !== null && result.distance_km < 100) ? "text-emerald-400" : "text-white"}`}>
                                                {result.distance_km === null ? "Tidak menebak" : (result.distance_km < 1000 ? `${Math.round(result.distance_km * 1000)} m` : `${result.distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`)}
                                            </div>
                                        </div>
                                        <div className="p-4 bg-emerald-500/10 rounded-2xl border border-emerald-500/20">
                                            <div className="text-[10px] font-black text-emerald-400/60 uppercase tracking-widest mb-1">Skor Didapat</div>
                                            <div className="text-3xl font-black text-emerald-400">+{result.score.toLocaleString("id-ID")}</div>
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-8">
                                    <button
                                        onClick={result.is_finished ? handleShowSummary : handleNextRound}
                                        className="w-full bg-white text-slate-950 py-5 rounded-2xl font-black text-lg flex items-center justify-center gap-3 hover:bg-slate-200 transition-all active:scale-95 shadow-xl shadow-white/10"
                                    >
                                        {result.is_finished ? "Lihat Ringkasan" : "Ronde Berikutnya"}
                                        <ArrowRight className="w-6 h-6" />
                                    </button>
                                </div>
                            </div>

                            <div className="w-full md:w-2/3 h-[300px] md:h-auto relative order-1 md:order-2 border-b md:border-b-0 md:border-l border-white/10">
                                <ResultMap data={result} />
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {summary && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 z-[110] bg-[#020617] p-6 overflow-y-auto"
                    >
                        <div className="max-w-4xl mx-auto py-20 space-y-12">
                            <div className="text-center space-y-4">
                                <Trophy className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
                                <h2 className="text-5xl font-black tracking-tighter uppercase mb-2">Game Selesai!</h2>

                                {summary.opponent ? (
                                    <div className="space-y-6">
                                        <p className={`text-3xl font-black uppercase tracking-widest bg-emerald-500/10 inline-block px-10 py-3 rounded-2xl border border-emerald-500/20 text-emerald-400`}>
                                            {summary.game.total_score > summary.opponent.total_score ? "ANDA MENANG!" : (summary.opponent.total_score > summary.game.total_score ? "ANDA KALAH" : "HASIL SERI")}
                                        </p>
                                        <div className="grid grid-cols-2 gap-8 max-w-2xl mx-auto">
                                            <div className="bg-emerald-500/10 p-8 rounded-[2.5rem] border-4 border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.2)]">
                                                <div className="text-sm font-black uppercase tracking-widest text-emerald-400/60 mb-1 leading-none">Anda</div>
                                                <div className="text-5xl font-black text-white">{summary.game.total_score.toLocaleString("id-ID")}</div>
                                            </div>
                                            <div className="bg-white/5 p-8 rounded-[2.5rem] border-4 border-white/10 opacity-60">
                                                <div className="text-sm font-black uppercase tracking-widest text-white/40 mb-1 leading-none">{summary.opponent.username}</div>
                                                <div className="text-5xl font-black text-white">{summary.opponent.total_score.toLocaleString("id-ID")}</div>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="text-7xl font-black tracking-tighter text-white drop-shadow-[0_0_20px_rgba(255,255,255,0.2)]">
                                            {summary.game.total_score.toLocaleString("id-ID")}
                                        </div>
                                        <p className="text-slate-500 font-bold uppercase tracking-widest">
                                            Poin dari {((REGION_SCORING[summary.game.region_type]?.maxScore || 5000) * summary.game.total_rounds).toLocaleString("id-ID")}
                                        </p>
                                    </>
                                )}
                            </div>

                            <div className="grid gap-4">
                                {summary.opponent ? (
                                    <div className="bg-white/5 border border-white/10 rounded-[2.5rem] overflow-hidden backdrop-blur-xl">
                                        <div className="bg-white/5 px-8 py-5 border-b border-white/10 flex items-center justify-between">
                                            <div className="text-[10px] font-black uppercase tracking-widest text-white/30">Anda</div>
                                            <h3 className="text-base font-black uppercase tracking-[0.3em] italic text-emerald-400">Detail Ronde</h3>
                                            <div className="text-[10px] font-black uppercase tracking-widest text-white/30 text-right">{summary.opponent.username}</div>
                                        </div>
                                        <div className="divide-y divide-white/10">
                                            {summary.rounds.map((r: any, idx: number) => {
                                                const or = summary.opponent.rounds[idx];
                                                return (
                                                    <div key={idx} className="px-8 py-6 grid grid-cols-[1fr_auto_1fr] items-center gap-10 hover:bg-white/5 transition-colors group">
                                                        <div className="text-left">
                                                            <div className="text-3xl font-black text-white group-hover:text-primary transition-colors">{r.score.toLocaleString("id-ID")}</div>
                                                            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Poin</div>
                                                        </div>
                                                        <div className="flex flex-col items-center">
                                                            <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[10px] font-black text-white/40 mb-2">
                                                                {idx + 1}
                                                            </div>
                                                            <div className="text-[10px] font-bold text-white/60 uppercase tracking-widest text-center truncate max-w-[150px]">{r.location_name}</div>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-3xl font-black text-white group-hover:text-emerald-400 transition-colors">
                                                                {or ? or.score.toLocaleString("id-ID") : "-"}
                                                            </div>
                                                            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">Poin</div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    summary.rounds.map((r: any) => (
                                        <div key={r.id} className="bg-white/5 border border-white/10 p-6 rounded-[2rem] flex items-center justify-between group hover:bg-white/10 transition-all">
                                            <div className="flex items-center gap-6">
                                                <div className="w-12 h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center font-black text-emerald-400 border border-emerald-500/20">{r.round}</div>
                                                <div>
                                                    <h4 className="font-bold text-lg text-white group-hover:text-emerald-400 transition-colors">{r.location_name}</h4>
                                                    <p className="text-slate-400 text-sm font-medium">{r.distance_km === null ? "Tidak menebak" : `${r.distance_km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-2xl font-black text-white">{r.score.toLocaleString("id-ID")}</div>
                                                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Poin</div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            <div className="flex justify-center pt-8">
                                <button
                                    onClick={() => window.location.href = "/dashboard"}
                                    className="bg-primary text-primary-foreground px-12 py-5 rounded-[2rem] font-black text-xl flex items-center gap-4 transition-all shadow-2xl shadow-primary/30 hover:scale-105 active:scale-95"
                                >
                                    KEMBALI KE DASHBOARD
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

        </div>
    );
}

function HUDCard({ label, value, icon }: { label: string, value: string, icon: React.ReactNode }) {
    return (
        <div className="bg-black/40 backdrop-blur-md px-6 py-4 rounded-3xl border border-white/10 shadow-2xl flex items-center gap-4 pointer-events-auto">
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center border border-white/10 text-slate-400">
                {icon}
            </div>
            <div>
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/30 leading-none mb-1">{label}</div>
                <div className="text-lg font-black tracking-tight text-white/90 leading-none">{value}</div>
            </div>
        </div>
    );
}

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
                icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 12, fillColor: '#10b981', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 }
            });

            new window.google.maps.Marker({
                position: data.guess,
                map: map,
                icon: { path: window.google.maps.SymbolPath.CIRCLE, scale: 10, fillColor: '#ef4444', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 }
            });

            new window.google.maps.Polyline({
                path: [data.actual, data.guess],
                geodesic: true,
                strokeColor: '#f59e0b',
                strokeOpacity: 0.9,
                strokeWeight: 3,
                map: map
            });

            const bounds = new window.google.maps.LatLngBounds();
            bounds.extend(data.actual);
            bounds.extend(data.guess);
            map.fitBounds(bounds, 80);
        }
    }, [data]);

    return <div ref={mapRef} className="w-full h-full" />;
}

const mapStyles: any[] = [];
