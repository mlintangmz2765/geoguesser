"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useToast } from "@/components/Toast";
import { Map as MapIcon } from "lucide-react";
import RegionPicker from "@/components/RegionPicker";

export default function NewGame() {
    const [creating, setCreating] = useState(false);
    const { showToast } = useToast();

    useEffect(() => {
        if (!localStorage.getItem("token")) window.location.href = "/";
    }, []);

    const handleStartGame = async (selection: any) => {
        setCreating(true);
        try {
            const token = localStorage.getItem("token");

            const body = {
                mode: "solo",
                ...selection
            };

            const res = await fetch("/api/game/new", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify(body)
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            window.location.href = `/game/${data.gameId}`;
        } catch (err: any) {
            showToast(err.message, "error");
        } finally {
            setCreating(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#020617] text-white pt-32 pb-20 px-6 md:px-10">
            <div className="max-w-5xl mx-auto space-y-12">

                <div className="text-center space-y-4">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center mx-auto border border-primary/30"
                    >
                        <MapIcon className="w-8 h-8 text-primary" />
                    </motion.div>
                    <h1 className="text-4xl md:text-5xl font-black tracking-tighter">Pilih Lokasi Bermain</h1>
                    <p className="text-slate-400 font-medium max-w-xl mx-auto">Dari benua hingga kota — pilih sedetail yang kamu mau.</p>
                </div>

                <RegionPicker onSelect={handleStartGame} creating={creating} />

            </div>
        </div>
    );
}
