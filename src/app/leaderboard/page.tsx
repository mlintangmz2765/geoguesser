"use client";

import React, { useEffect, useState } from "react";
import {
    Trophy,
    Medal,
    TrendingUp,
    MapPin,
    Users,
    Search,
    ChevronRight,
    Loader2
} from "lucide-react";
import { motion } from "framer-motion";

interface LeaderboardEntry {
    username: string;
    total_score: number;
    games_played: number;
    avg_score: number;
    rank?: number;
}

export default function Leaderboard() {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");

    useEffect(() => {
        if (!localStorage.getItem("token")) {
            window.location.href = "/";
            return;
        }

        const fetchLeaderboard = async () => {
            try {
                const res = await fetch("/api/leaderboard");
                const data = await res.json();
                setEntries(data);
            } catch (err) {
                console.error("Leaderboard fetch error:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchLeaderboard();
    }, []);

    const filteredEntries = entries.filter(e =>
        e.username.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (loading) {
        return (
            <div className="min-h-screen bg-[#020617] flex items-center justify-center">
                <Loader2 className="w-12 h-12 text-primary animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#020617] text-white pt-32 pb-20 px-6 md:px-10">
            <div className="max-w-4xl mx-auto space-y-12">

                <div className="text-center space-y-4">
                    <motion.div
                        initial={{ y: -20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        className="w-20 h-20 bg-yellow-500/20 rounded-[2rem] flex items-center justify-center mx-auto border border-yellow-500/30 shadow-[0_0_50px_rgba(234,179,8,0.2)]"
                    >
                        <Trophy className="w-10 h-10 text-yellow-500" />
                    </motion.div>
                    <h1 className="text-5xl font-black tracking-tighter">Papan Peringkat</h1>
                    <p className="text-slate-400 font-medium">Pemain terbaik GeoGuesser dari seluruh penjuru dunia.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-10">
                    {entries.slice(0, 3).map((player, idx) => (
                        <PodiumCard
                            key={player.username}
                            player={player}
                            place={idx === 0 ? 1 : idx === 1 ? 2 : 3}
                        />
                    ))}
                </div>

                <div className="bg-white/5 border border-white/10 rounded-[2.5rem] overflow-hidden">
                    <div className="p-6 border-b border-white/10 bg-black/20">
                        <div className="relative group">
                            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-primary transition-colors" />
                            <input
                                type="text"
                                placeholder="Cari pemain..."
                                className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-14 pr-6 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all font-medium"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="divide-y divide-white/5">
                        {filteredEntries.map((player, idx) => (
                            <LeaderboardRow
                                key={player.username}
                                player={player}
                                rank={idx + 1}
                            />
                        ))}
                        {filteredEntries.length === 0 && (
                            <div className="p-20 text-center text-slate-500 font-bold italic">
                                Pemain tidak ditemukan.
                            </div>
                        )}
                    </div>
                </div>

            </div>
        </div>
    );
}

function PodiumCard({ player, place }: { player: LeaderboardEntry, place: number }) {
    const config: any = {
        1: { color: "text-yellow-500", bg: "bg-yellow-500/10", border: "border-yellow-500/30", size: "h-[320px]", shadow: "shadow-yellow-500/10" },
        2: { color: "text-slate-300", bg: "bg-slate-300/10", border: "border-slate-300/30", size: "h-[280px]", shadow: "shadow-slate-300/10" },
        3: { color: "text-amber-700", bg: "bg-amber-700/10", border: "border-amber-700/30", size: "h-[260px]", shadow: "shadow-amber-700/10" }
    };

    const c = config[place];
    const order = place === 1 ? "md:order-2" : place === 2 ? "md:order-1" : "md:order-3";

    return (
        <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: place * 0.1 }}
            className={`relative ${c.size} ${order} ${c.bg} ${c.border} rounded-[2.5rem] p-8 flex flex-col items-center justify-center text-center border-2 shadow-2xl ${c.shadow}`}
        >
            <div className={`absolute -top-6 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-[#020617] border-2 ${c.border} flex items-center justify-center font-black ${c.color} text-xl shadow-xl`}>
                {place}
            </div>
            <div className="w-20 h-20 bg-black/40 rounded-full flex items-center justify-center mb-6 border border-white/10 relative">
                <Users className={`w-10 h-10 ${c.color}`} />
                <div className={`absolute -right-1 -bottom-1 w-8 h-8 rounded-full ${c.bg} border-2 ${c.border} flex items-center justify-center`}>
                    <Medal className={`w-4 h-4 ${c.color}`} />
                </div>
            </div>
            <h3 className="text-xl font-black truncate w-full mb-1">{player.username}</h3>
            <div className="text-3xl font-black text-white mb-4 tracking-tighter">
                {(player.total_score || 0).toLocaleString("id-ID")}
            </div>
            <div className="flex flex-col gap-1 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                <span>{player.games_played || 0} Games</span>
                <span>Avg: {Math.round(player.avg_score || 0).toLocaleString("id-ID")}</span>
            </div>
        </motion.div>
    );
}

function LeaderboardRow({ player, rank }: { player: LeaderboardEntry, rank: number }) {
    return (
        <div className="p-6 flex items-center justify-between hover:bg-white/5 transition-colors group cursor-default">
            <div className="flex items-center gap-6">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm border ${rank <= 3 ? "bg-primary/20 text-white border-primary/30" : "bg-white/5 text-slate-500 border-white/10"
                    }`}>
                    {rank}
                </div>
                <div>
                    <h4 className="font-bold text-lg group-hover:text-white transition-colors">{player.username}</h4>
                    <div className="flex items-center gap-3 text-xs font-bold text-slate-500 uppercase tracking-widest">
                        <span>{player.games_played} Games</span>
                        <span>•</span>
                        <span>Avg {Math.round(player.avg_score || 0).toLocaleString("id-ID")}</span>
                    </div>
                </div>
            </div>
            <div className="text-right flex items-center gap-6">
                <div>
                    <div className="text-2xl font-black tracking-tighter text-white tabular-nums">
                        {(player.total_score || 0).toLocaleString("id-ID")}
                    </div>
                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-widest leading-none">Total Poin</div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-700 group-hover:text-white transition-colors" />
            </div>
        </div>
    );
}
