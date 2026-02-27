"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/ConfirmModal";
import {
    Trophy,
    History,
    PlusCircle,
    Users,
    TrendingUp,
    Calendar,
    MapPin,
    Play,
    ArrowRight,
    Star,
    Trash2,
    Loader2
} from "lucide-react";

interface Game {
    id: string;
    mode: "solo" | "multiplayer" | "multi";
    region_type: string;
    region_value: string | null;
    total_score: number;
    status: string;
    room_id: string | null;
    created_at: string;
}

interface Invite {
    id: number;
    host_username: string;
    region_type: string;
    region_value: string;
}

export default function Dashboard() {
    const [games, setGames] = useState<Game[]>([]);
    const [invites, setInvites] = useState<Invite[]>([]);
    const [loading, setLoading] = useState(true);
    const { showToast } = useToast();
    const { showConfirm } = useConfirm();
    const [user, setUser] = useState<any>(null);

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            window.location.href = "/";
            return;
        }

        const storedUser = localStorage.getItem("user");
        if (storedUser) setUser(JSON.parse(storedUser));

        const fetchData = async () => {
            try {
                const token = localStorage.getItem("token");
                const [gamesRes, invitesRes] = await Promise.all([
                    fetch("/api/game/history", { headers: { "Authorization": `Bearer ${token}` } }),
                    fetch("/api/multiplayer/pending", { headers: { "Authorization": `Bearer ${token}` } })
                ]);

                const gamesData = await gamesRes.json();
                const invitesData = await invitesRes.json();

                setGames(Array.isArray(gamesData) ? gamesData : []);
                setInvites(Array.isArray(invitesData) ? invitesData : []);
            } catch (err) {
                console.error("Dashboard load error:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    const finishedGames = games.filter(g => g.status === "finished");
    const stats = {
        total: finishedGames.length,
        avg: finishedGames.length > 0 ? Math.round(finishedGames.reduce((s, g) => s + g.total_score, 0) / finishedGames.length) : 0,
        best: finishedGames.length > 0 ? Math.max(...finishedGames.map(g => g.total_score)) : 0
    };

    const handleCreateGame = () => {
        window.location.href = "/game/new";
    };

    const handleJoinInvite = (roomId: number) => {
        window.location.href = `/multiplayer/room/${roomId}`;
    };

    const handleDeleteGame = async (gameId: string) => {
        showConfirm({
            title: "Hapus Riwayat Game",
            message: "Apakah Anda yakin ingin menghapus riwayat game ini? Tindakan ini tidak dapat dibatalkan.",
            confirmText: "Hapus",
            onConfirm: async () => {
                try {
                    const token = localStorage.getItem("token");
                    const res = await fetch(`/api/game/${gameId}`, {
                        method: "DELETE",
                        headers: { "Authorization": `Bearer ${token}` }
                    });
                    if (!res.ok) {
                        const data = await res.json();
                        throw new Error(data.error);
                    }
                    setGames(prev => prev.filter(g => g.id !== gameId));
                    showToast("Riwayat game berhasil dihapus", "success");
                } catch (err: any) {
                    showToast(err.message || "Gagal menghapus game", "error");
                }
            }
        });
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-black flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#020617] text-white pt-32 pb-20 px-6 md:px-10">
            <div className="max-w-6xl mx-auto space-y-10">

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <h1 className="text-4xl font-black tracking-tight mb-2">
                            Halo, <span className="text-white">{user?.username || "Pemain"}</span>!
                        </h1>
                        <p className="text-slate-400 font-medium text-lg">Siap untuk menebak lokasi hari ini?</p>
                    </div>
                    <div className="flex gap-4">
                        <button
                            onClick={handleCreateGame}
                            className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-3.5 rounded-2xl font-bold flex items-center gap-2 transition-all shadow-xl shadow-primary/20 active:scale-95"
                        >
                            <PlusCircle className="w-5 h-5" />
                            Game Baru
                        </button>
                        <button
                            onClick={() => window.location.href = "/multiplayer"}
                            className="bg-white/5 hover:bg-white/10 px-6 py-3.5 rounded-2xl font-bold flex items-center gap-2 transition-all active:scale-95 border border-white/10"
                        >
                            <Users className="w-5 h-5" />
                            Multiplayer
                        </button>
                    </div>
                </div>

                {invites.length > 0 && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-primary/10 border border-primary/30 p-6 rounded-[2rem] flex flex-col md:flex-row items-center justify-between gap-6 ring-4 ring-primary/5"
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-primary/20 rounded-xl flex items-center justify-center">
                                <Users className="w-6 h-6 text-primary" />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold">Undangan Menunggu</h3>
                                <p className="text-primary/70 font-medium">Anda memiliki {invites.length} tantangan multiplayer</p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-3">
                            {invites.map(inv => (
                                <button
                                    key={inv.id}
                                    onClick={() => handleJoinInvite(inv.id)}
                                    className="bg-primary text-primary-foreground px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all hover:scale-105 active:scale-95 text-sm"
                                >
                                    <Play className="w-4 h-4 fill-current" />
                                    Gabung {inv.host_username}
                                </button>
                            ))}
                        </div>
                    </motion.div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <StatCard
                        icon={<Trophy className="text-yellow-500" />}
                        label="Total Game"
                        value={stats.total}
                        color="yellow"
                    />
                    <StatCard
                        icon={<TrendingUp className="text-emerald-500" />}
                        label="Skor Rata-rata"
                        value={stats.avg.toLocaleString("id-ID")}
                        color="emerald"
                    />
                    <StatCard
                        icon={<Star className="text-blue-500" />}
                        label="Skor Terbaik"
                        value={stats.best.toLocaleString("id-ID")}
                        color="blue"
                    />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
                    <div className="lg:col-span-2 space-y-6">
                        <div className="flex items-center justify-between">
                            <h2 className="text-2xl font-bold flex items-center gap-3">
                                <History className="text-primary w-6 h-6" />
                                Riwayat Game
                            </h2>
                        </div>

                        {loading ? (
                            <div className="bg-white/5 border border-white/10 rounded-[2.5rem] p-16 flex flex-col items-center gap-4 text-slate-500">
                                <Loader2 className="w-10 h-10 animate-spin" />
                                <span className="font-bold uppercase tracking-widest text-xs">Memuat riwayat...</span>
                            </div>
                        ) : games.length === 0 ? (
                            <div className="bg-white/5 border border-white/10 rounded-[2.5rem] p-16 text-center">
                                <div className="w-20 h-20 bg-white/5 rounded-[2rem] flex items-center justify-center mx-auto mb-6">
                                    <Trophy className="w-10 h-10 text-slate-700" />
                                </div>
                                <h3 className="text-2xl font-bold mb-2">Belum Ada Permainan</h3>
                                <p className="text-slate-500 max-w-xs mx-auto mb-8 font-medium">Kamu belum pernah bermain. Mulai petualangan pertamamu sekarang!</p>
                                <button
                                    onClick={() => window.location.href = "/game/new"}
                                    className="bg-primary text-primary-foreground px-10 py-4 rounded-2xl font-black transition-all hover:scale-105 active:scale-95"
                                >
                                    MAIN SEKARANG
                                </button>
                            </div>
                        ) : (
                            <div className="grid gap-4">
                                {games.map(game => (
                                    <GameItem key={game.id} game={game} onDelete={handleDeleteGame} />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="space-y-6">
                        <h2 className="text-2xl font-bold">Tips Master</h2>
                        <div className="bg-white/5 border border-white/10 p-8 rounded-[2.5rem] space-y-6">
                            <Tip
                                title="Gunakan Detail"
                                text="Perhatikan bahasa di papan jalan atau plat nomor kendaraan untuk menentukan negara."
                            />
                            <Tip
                                title="Matahari & Bayangan"
                                text="Lihat posisi matahari. Jika di utara, kemungkinan besar Anda berada di belahan bumi selatan."
                            />
                            <Tip
                                title="Vegetasi"
                                text="Tanaman tropis berbeda dengan tanaman di daerah iklim sedang atau dingin."
                            />
                        </div>

                        <div className="bg-gradient-to-br from-primary/20 to-purple-600/20 border border-primary/20 p-8 rounded-[2.5rem] relative overflow-hidden group">
                            <div className="relative z-10">
                                <h3 className="text-xl font-bold mb-2">Papan Peringkat</h3>
                                <p className="text-slate-400 text-sm mb-6 font-medium">Lihat peringkat Anda dibandingkan pemain lainnya.</p>
                                <button
                                    onClick={() => window.location.href = "/leaderboard"}
                                    className="bg-primary text-primary-foreground px-6 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 group-hover:gap-3 transition-all"
                                >
                                    Lihat Leaderboard
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                            <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:opacity-20 transition-opacity">
                                <Trophy className="w-32 h-32" />
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode, label: string, value: string | number, color: string }) {
    const colorMap: any = {
        yellow: "bg-yellow-500/10 border-yellow-500/20",
        emerald: "bg-emerald-500/10 border-emerald-500/20",
        blue: "bg-blue-500/10 border-blue-500/20"
    };

    return (
        <div className={`p-8 rounded-[2.5rem] border ${colorMap[color] || "bg-white/5 border-white/10"}`}>
            <div className="flex items-center gap-4 mb-4">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/5 border border-white/10">
                    {icon}
                </div>
                <span className="text-slate-400 font-bold text-sm uppercase tracking-widest">{label}</span>
            </div>
            <div className="text-4xl font-black tracking-tighter">{value}</div>
        </div>
    );
}

function GameItem({ game, onDelete }: { game: Game; onDelete: (id: string) => void }) {
    const date = new Date(game.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
    const regionLabel = game.region_type === "global" ? "Seluruh Dunia" : (game.region_value || "Region Kustom");

    return (
        <div
            className={`bg-white/5 hover:bg-white/10 cursor-pointer active:scale-[0.99] border border-white/5 hover:border-white/20 p-6 rounded-[2rem] flex items-center justify-between transition-all group`}
            onClick={() => {
                if ((game.mode === "multiplayer" || game.mode === "multi") && game.room_id) {
                    window.location.href = `/multiplayer/room/${game.room_id}`;
                } else {
                    window.location.href = `/game/${game.id}`;
                }
            }}
        >
            <div className="flex items-center gap-6">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center bg-white/5 border border-white/10 shadow-lg group-hover:border-primary/50 transition-colors`}>
                    {game.mode === "solo" ? <Play className="w-6 h-6 text-slate-300 group-hover:text-white transition-colors" /> : <Users className="w-6 h-6 text-slate-300 group-hover:text-white transition-colors" />}
                </div>
                <div>
                    <h4 className="font-bold text-lg group-hover:text-white transition-colors">{regionLabel}</h4>
                    <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-tighter ${game.mode === "solo" ? "bg-blue-500/10 text-blue-400" : "bg-purple-500/10 text-purple-400"}`}>
                            {game.mode}
                        </span>
                        <div className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5" />
                            {date}
                        </div>
                        <span>•</span>
                        <div className={`flex items-center gap-1.5 ${game.status === "finished" ? "text-emerald-500/80" : "text-yellow-500/80"}`}>
                            {game.status === "finished" ? "Selesai" : "Berlangsung"}
                        </div>
                    </div>
                </div>
            </div>
            <div className="flex items-center gap-4">
                <div className="text-right">
                    <div className="text-2xl font-black tracking-tighter text-white/90">{game.total_score.toLocaleString("id-ID")}</div>
                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">Poin</div>
                </div>
                <button
                    onClick={(e) => { e.stopPropagation(); onDelete(game.id); }}
                    className="w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/0 hover:bg-red-500/20 text-slate-600 hover:text-red-400 transition-all border border-transparent hover:border-red-500/30"
                    title="Hapus"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

function Tip({ title, text }: { title: string, text: string }) {
    return (
        <div className="space-y-1">
            <h4 className="font-bold text-white/90 text-sm flex items-center gap-2">
                <div className="w-1 h-1 bg-primary rounded-full" />
                {title}
            </h4>
            <p className="text-slate-400 text-sm leading-relaxed font-medium">
                {text}
            </p>
        </div>
    );
}
