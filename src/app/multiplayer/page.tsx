"use client";

import React, { useState, useEffect } from "react";
import {
    Users,
    Plus,
    Mail,
    Globe,
    ArrowRight,
    MapPin,
    Play,
    Loader2,
    Copy,
    Check,
    Search,
    ChevronRight,
    Hash,
    History,
    Trash2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/ConfirmModal";
import RegionPicker from "@/components/RegionPicker";

interface Invite {
    id: number;
    host_username: string;
    region_type: string;
    region_value: string;
}

export default function MultiplayerLobby() {
    const [activeTab, setActiveTab] = useState<"create" | "join" | "history">("create");
    const [invites, setInvites] = useState<Invite[]>([]);
    const [loading, setLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [createdRoomId, setCreatedRoomId] = useState<string | null>(null);
    const [inviteUsername, setInviteUsername] = useState("");
    const [inviteStatus, setInviteStatus] = useState({ message: "", type: "" });
    const [roomCode, setRoomCode] = useState("");
    const [myRooms, setMyRooms] = useState<any[]>([]);
    const { showToast } = useToast();
    const { showConfirm } = useConfirm();

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            window.location.href = "/";
            return;
        }

        if (activeTab === "join") {
            loadInvites();
        } else if (activeTab === "history") {
            loadMyRooms();
        }
    }, [activeTab]);

    const loadInvites = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/multiplayer/pending", {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            setInvites(data);
        } catch (err) {
            console.error("Load invites error:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleCreateRoom = async (selection: any) => {
        setCreating(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/multiplayer/create", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify(selection)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            setCreatedRoomId(data.room_id);
        } catch (err: any) {
            showToast(err.message, "error");
        } finally {
            setCreating(false);
        }
    };

    const loadMyRooms = async () => {
        setLoading(true);
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/multiplayer/rooms", {
                headers: { "Authorization": `Bearer ${token}` }
            });
            const data = await res.json();
            setMyRooms(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error("Load rooms error:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteRoom = async (roomId: string) => {
        showConfirm({
            title: "Hapus Room",
            message: "Apakah Anda yakin ingin menghapus room ini? Pemain lain tidak akan bisa bergabung lagi.",
            confirmText: "Hapus",
            onConfirm: async () => {
                try {
                    const token = localStorage.getItem("token");
                    const res = await fetch(`/api/multiplayer/room/${roomId}`, {
                        method: "DELETE",
                        headers: { "Authorization": `Bearer ${token}` }
                    });
                    if (!res.ok) {
                        const d = await res.json();
                        throw new Error(d.error);
                    }
                    setMyRooms(prev => prev.filter(r => r.id !== roomId));
                    showToast("Room berhasil dihapus", "success");
                } catch (err: any) {
                    showToast(err.message || "Gagal menghapus room", "error");
                }
            }
        });
    };

    const handleInviteUser = async () => {
        if (!inviteUsername || !createdRoomId) return;
        setInviteStatus({ message: "Mengirim...", type: "info" });
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/multiplayer/invite", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ room_id: createdRoomId, username: inviteUsername })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            setInviteStatus({ message: `Undangan terkirim ke ${inviteUsername}!`, type: "success" });
            setInviteUsername("");
        } catch (err: any) {
            setInviteStatus({ message: err.message, type: "error" });
        }
    };

    const handleJoinRoom = async (roomId: string | number) => {
        try {
            const token = localStorage.getItem("token");
            const res = await fetch("/api/multiplayer/join", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({ room_id: roomId })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Gagal bergabung ke room");

            window.location.href = `/multiplayer/room/${roomId}`;
        } catch (err: any) {
            showToast(err.message, "error");
        }
    };

    return (
        <div className="min-h-screen bg-[#020617] text-white pt-32 pb-20 px-6 md:px-10">
            <div className="max-w-4xl mx-auto space-y-12">

                <div className="text-center space-y-4">
                    <motion.div
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center mx-auto border border-primary/30"
                    >
                        <Users className="w-8 h-8 text-primary" />
                    </motion.div>
                    <h1 className="text-5xl font-black tracking-tighter">Multiplayer</h1>
                    <p className="text-slate-400 font-medium">Buktikan bahwa kamu lebih tahu dunia daripada temanmu.</p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-[3rem] overflow-hidden">
                    <div className="flex border-b border-white/10 bg-black/20 p-2">
                        <TabButton active={activeTab === "create"} onClick={() => setActiveTab("create")} label="Buat Room" icon={<Plus className="w-4 h-4" />} />
                        <TabButton active={activeTab === "join"} onClick={() => setActiveTab("join")} label="Cari Undangan" icon={<Mail className="w-4 h-4" />} />
                        <TabButton active={activeTab === "history"} onClick={() => setActiveTab("history")} label="Riwayat" icon={<History className="w-4 h-4" />} />
                    </div>

                    <div className="p-8 md:p-12">
                        <AnimatePresence mode="wait">
                            {activeTab === "create" ? (
                                <motion.div
                                    key="create"
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 20 }}
                                    className="space-y-8"
                                >
                                    {!createdRoomId ? (
                                        <div className="space-y-8">
                                            <div className="text-center space-y-2">
                                                <h3 className="text-2xl font-black">Buat Room Baru</h3>
                                                <p className="text-slate-400">Pilih wilayah bermain untuk tantang temanmu.</p>
                                            </div>
                                            <RegionPicker onSelect={handleCreateRoom} creating={creating} buttonLabel="BUAT ROOM" />
                                        </div>
                                    ) : (
                                        <div className="space-y-8">
                                            <div className="bg-emerald-500/10 border border-emerald-500/20 p-8 rounded-[2rem] flex flex-col md:flex-row items-center justify-between gap-6">
                                                <div>
                                                    <h3 className="text-xl font-bold text-emerald-400">Room Berhasil Dibuat!</h3>
                                                    <p className="text-slate-400">ID Room: <span className="text-white font-mono font-bold tracking-widest">{createdRoomId}</span></p>
                                                </div>
                                                <button
                                                    onClick={() => handleJoinRoom(createdRoomId!)}
                                                    className="bg-emerald-500 text-slate-950 px-8 py-3 rounded-xl font-black flex items-center gap-2 hover:bg-emerald-400 transition-all"
                                                >
                                                    GABUNG LOBBY
                                                    <ArrowRight className="w-5 h-5" />
                                                </button>
                                            </div>

                                            <div className="space-y-4">
                                                <label className="text-sm font-black uppercase tracking-widest text-slate-500 ml-2">Undang Pemain</label>
                                                <div className="flex gap-4">
                                                    <div className="relative flex-1 group">
                                                        <Users className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-primary transition-colors" />
                                                        <input
                                                            type="text"
                                                            placeholder="Masukkan username teman..."
                                                            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-14 pr-6 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all font-medium placeholder:text-slate-600"
                                                            value={inviteUsername}
                                                            onChange={(e) => setInviteUsername(e.target.value)}
                                                        />
                                                    </div>
                                                    <button
                                                        onClick={handleInviteUser}
                                                        className="bg-primary text-primary-foreground px-8 py-4 rounded-2xl font-black transition-all hover:scale-105 active:scale-95"
                                                    >
                                                        KIRIM
                                                    </button>
                                                </div>
                                                {inviteStatus.message && (
                                                    <p className={`text-sm font-bold ml-2 ${inviteStatus.type === "success" ? "text-emerald-400" : inviteStatus.type === "error" ? "text-red-400" : "text-blue-400"}`}>
                                                        {inviteStatus.message}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </motion.div>
                            ) : activeTab === "join" ? (
                                <motion.div
                                    key="join"
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    className="space-y-6"
                                >
                                    <div className="bg-white/5 border border-white/10 p-6 rounded-[2rem] space-y-4">
                                        <h3 className="text-lg font-bold flex items-center gap-2">
                                            <Hash className="w-5 h-5 text-primary" />
                                            Gabung dengan Kode
                                        </h3>
                                        <div className="flex gap-4">
                                            <div className="relative flex-1 group">
                                                <input
                                                    type="text"
                                                    placeholder="Masukkan kode room..."
                                                    className="w-full bg-white/10 border border-white/10 rounded-2xl py-4 px-6 focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all font-mono font-bold text-lg uppercase tracking-widest placeholder:text-slate-600 placeholder:font-normal placeholder:text-sm placeholder:tracking-normal"
                                                    value={roomCode}
                                                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                                                    maxLength={8}
                                                    onKeyDown={(e) => { if (e.key === "Enter" && roomCode.trim()) handleJoinRoom(roomCode.trim()); }}
                                                />
                                            </div>
                                            <button
                                                onClick={() => { if (roomCode.trim()) handleJoinRoom(roomCode.trim()); }}
                                                disabled={!roomCode.trim()}
                                                className="bg-primary text-primary-foreground px-8 py-4 rounded-2xl font-black transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
                                            >
                                                GABUNG
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-4">
                                        <div className="flex-1 h-px bg-white/10" />
                                        <span className="text-slate-600 text-xs font-bold uppercase tracking-widest">atau</span>
                                        <div className="flex-1 h-px bg-white/10" />
                                    </div>

                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-xl font-bold">Undangan Masuk</h3>
                                        <button onClick={loadInvites} className="text-primary text-sm font-bold hover:underline">Refresh</button>
                                    </div>

                                    {loading ? (
                                        <div className="py-20 flex flex-col items-center gap-4 text-slate-500">
                                            <Loader2 className="w-8 h-8 animate-spin" />
                                            <span className="font-bold uppercase tracking-widest text-xs">Mencari Undangan...</span>
                                        </div>
                                    ) : invites.length === 0 ? (
                                        <div className="bg-white/5 border border-white/10 border-dashed p-20 rounded-[2.5rem] text-center space-y-4">
                                            <Mail className="w-12 h-12 text-slate-700 mx-auto" />
                                            <p className="text-slate-500 font-medium">Tidak ada undangan tertunda saat ini.</p>
                                        </div>
                                    ) : (
                                        <div className="grid gap-4">
                                            {invites.map(inv => (
                                                <div key={inv.id} className="bg-white/5 border border-white/10 p-6 rounded-[2rem] flex items-center justify-between group hover:border-primary/50 transition-colors">
                                                    <div className="flex items-center gap-6">
                                                        <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center border border-white/10 text-primary">
                                                            <Users className="w-7 h-7" />
                                                        </div>
                                                        <div>
                                                            <h4 className="font-bold text-lg">{inv.host_username} memberimu tantangan!</h4>
                                                            <p className="text-slate-500 text-sm font-medium">{inv.region_type === "global" ? "Seluruh Dunia" : inv.region_value}</p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        onClick={() => handleJoinRoom(inv.id)}
                                                        className="bg-primary text-primary-foreground px-8 py-3 rounded-xl font-black flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
                                                    >
                                                        <Play className="w-4 h-4 fill-current" />
                                                        TERIMA
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </motion.div>
                            ) : activeTab === "history" ? (
                                <motion.div
                                    key="history"
                                    initial={{ opacity: 0, x: 20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: -20 }}
                                    className="space-y-6"
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-xl font-bold">Riwayat Room</h3>
                                        <button onClick={loadMyRooms} className="text-primary text-sm font-bold hover:underline">Refresh</button>
                                    </div>
                                    {loading ? (
                                        <div className="py-20 flex flex-col items-center gap-4 text-slate-500">
                                            <Loader2 className="w-8 h-8 animate-spin" />
                                            <span className="font-bold uppercase tracking-widest text-xs">Memuat...</span>
                                        </div>
                                    ) : myRooms.length === 0 ? (
                                        <div className="bg-white/5 border border-white/10 border-dashed p-20 rounded-[2.5rem] text-center space-y-4">
                                            <History className="w-12 h-12 text-slate-700 mx-auto" />
                                            <p className="text-slate-500 font-medium">Belum ada riwayat room.</p>
                                        </div>
                                    ) : (
                                        <div className="grid gap-4">
                                            {myRooms.map((room: any) => {
                                                const user = JSON.parse(localStorage.getItem("user") || "{}");
                                                const amHost = room.host_id === user.id;
                                                const statusColor = room.status === "finished" ? "emerald" : room.status === "active" ? "blue" : "amber";
                                                const statusLabel = room.status === "finished" ? "Selesai" : room.status === "active" ? "Bermain" : "Menunggu";
                                                return (
                                                    <div key={room.id} className="bg-white/5 border border-white/10 p-6 rounded-[2rem] flex items-center justify-between group hover:border-white/20 transition-colors">
                                                        <div className="flex items-center gap-5">
                                                            <div className={`w-12 h-12 bg-${statusColor}-500/10 rounded-2xl flex items-center justify-center border border-${statusColor}-500/20`}>
                                                                <Users className={`w-6 h-6 text-${statusColor}-400`} />
                                                            </div>
                                                            <div>
                                                                <div className="flex items-center gap-3">
                                                                    <h4 className="font-bold text-lg">
                                                                        Room <span className="font-mono text-sm text-slate-400">{room.id?.toString().slice(0, 8)}...</span>
                                                                    </h4>
                                                                    <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-${statusColor}-500/10 text-${statusColor}-400 border border-${statusColor}-500/20`}>
                                                                        {statusLabel}
                                                                    </span>
                                                                </div>
                                                                <p className="text-slate-500 text-sm font-medium">
                                                                    {amHost ? "Kamu host" : "Kamu guest"} · {room.region_type === "global" ? "Seluruh Dunia" : room.region_value}
                                                                    {room.created_at && ` · ${new Date(room.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-3">
                                                            {room.status !== "finished" && (
                                                                <button
                                                                    onClick={() => handleJoinRoom(room.id)}
                                                                    className="bg-primary text-primary-foreground px-6 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
                                                                >
                                                                    <Play className="w-3.5 h-3.5 fill-current" />
                                                                    MASUK
                                                                </button>
                                                            )}
                                                            {amHost && (
                                                                <button
                                                                    onClick={() => handleDeleteRoom(room.id)}
                                                                    className="text-red-400/50 hover:text-red-400 p-2.5 rounded-xl hover:bg-red-500/10 transition-all"
                                                                    title="Hapus Room"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </motion.div>
                            ) : null}
                        </AnimatePresence>
                    </div>
                </div>

            </div>
        </div>
    );
}

function TabButton({ active, onClick, label, icon }: { active: boolean, onClick: () => void, label: string, icon: React.ReactNode }) {
    return (
        <button
            onClick={onClick}
            className={`flex items-center justify-center gap-3 flex-1 py-5 font-black uppercase tracking-widest text-sm transition-all relative border-r border-white/10 last:border-0 hover:bg-white/5 ${active ? "text-white bg-primary/20" : "text-slate-500"
                }`}
        >
            {icon}
            {label}
            {active && <motion.div layoutId="tab-underline-mp" className="absolute bottom-0 inset-x-0 h-1 bg-primary" />}
        </button>
    );
}
