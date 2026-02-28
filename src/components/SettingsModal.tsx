"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Settings, X, Volume2, VolumeX, Sparkles, Eye, EyeOff } from "lucide-react";

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
    const [musicEnabled, setMusicEnabled] = useState(true);
    const [hintsEnabled, setHintsEnabled] = useState(true);

    useEffect(() => {
        const loadSettings = () => {
            const savedMusic = localStorage.getItem("game_music_enabled");
            const savedHints = localStorage.getItem("game_hints_enabled");

            if (savedMusic !== null) setMusicEnabled(savedMusic === "true");
            if (savedHints !== null) setHintsEnabled(savedHints === "true");
        };

        loadSettings();

        const handleSettings = (e: any) => {
            if (e.detail.musicEnabled !== undefined) setMusicEnabled(e.detail.musicEnabled);
            if (e.detail.hintsEnabled !== undefined) setHintsEnabled(e.detail.hintsEnabled);
        };

        window.addEventListener("settings-changed", handleSettings);
        return () => window.removeEventListener("settings-changed", handleSettings);
    }, []);

    const toggleMusic = () => {
        const newState = !musicEnabled;
        setMusicEnabled(newState);
        localStorage.setItem("game_music_enabled", newState.toString());
        // Dispatch custom event for MusicPlayer
        window.dispatchEvent(new CustomEvent("settings-changed", {
            detail: { musicEnabled: newState, hintsEnabled }
        }));
    };

    const toggleHints = () => {
        const newState = !hintsEnabled;
        setHintsEnabled(newState);
        localStorage.setItem("game_hints_enabled", newState.toString());
        // Dispatch custom event for Game Pages
        window.dispatchEvent(new CustomEvent("settings-changed", {
            detail: { musicEnabled, hintsEnabled: newState }
        }));
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[10001] flex items-center justify-center p-6">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9, y: 20 }}
                        className="relative w-full max-w-md bg-slate-900/90 border border-white/10 backdrop-blur-xl rounded-[2.5rem] shadow-2xl overflow-hidden"
                    >
                        <div className="p-8">
                            <div className="flex items-center justify-between mb-8">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-primary/20 rounded-xl flex items-center justify-center border border-primary/30">
                                        <Settings className="w-5 h-5 text-primary" />
                                    </div>
                                    <h3 className="text-xl font-black tracking-tight text-white uppercase italic">Pengaturan</h3>
                                </div>
                                <button
                                    onClick={onClose}
                                    className="w-10 h-10 bg-white/5 hover:bg-white/10 rounded-xl flex items-center justify-center text-white/40 hover:text-white transition-all"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="space-y-4">
                                {/* Music Toggle */}
                                <div
                                    onClick={toggleMusic}
                                    className={`p-6 rounded-3xl border transition-all cursor-pointer group ${musicEnabled ? "bg-primary/10 border-primary/30" : "bg-white/5 border-white/10"}`}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${musicEnabled ? "bg-primary text-white" : "bg-white/10 text-white/40"}`}>
                                                {musicEnabled ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
                                            </div>
                                            <div className="text-left">
                                                <p className="font-black text-white uppercase tracking-widest text-xs mb-1">Musik Latar</p>
                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter">
                                                    {musicEnabled ? "Aktif - Nikmati suasana" : "Mati - Fokus pada visual"}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`w-12 h-6 shrink-0 rounded-full p-1 relative transition-all ${musicEnabled ? "bg-primary" : "bg-slate-700"}`}>
                                            <motion.div
                                                animate={{ x: musicEnabled ? 24 : 0 }}
                                                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                                className="w-4 h-4 bg-white rounded-full shadow-sm"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Hints Toggle */}
                                <div
                                    onClick={toggleHints}
                                    className={`p-6 rounded-3xl border transition-all cursor-pointer group ${hintsEnabled ? "bg-emerald-500/10 border-emerald-500/30" : "bg-white/5 border-white/10"}`}
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all ${hintsEnabled ? "bg-emerald-500 text-slate-950" : "bg-white/10 text-white/40"}`}>
                                                {hintsEnabled ? <Sparkles className="w-6 h-6" /> : <EyeOff className="w-6 h-6" />}
                                            </div>
                                            <div className="text-left">
                                                <p className="font-black text-white uppercase tracking-widest text-xs mb-1">Pemandu</p>
                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tighter">
                                                    {hintsEnabled ? "Aktif - Anda akan mendapatkan bantuan petunjuk (Penalti Skor 30%)" : "Mati - Uji kemampuan murni Anda"}
                                                </p>
                                            </div>
                                        </div>
                                        <div className={`w-12 h-6 shrink-0 rounded-full p-1 relative transition-all ${hintsEnabled ? "bg-emerald-500" : "bg-slate-700"}`}>
                                            <motion.div
                                                animate={{ x: hintsEnabled ? 24 : 0 }}
                                                transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                                className="w-4 h-4 bg-white rounded-full shadow-sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-8 pt-8 border-t border-white/5 text-center">
                                <p className="text-[9px] font-bold text-slate-600 uppercase tracking-[0.3em]">GeoGuesser Premium v1.0</p>
                            </div>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
