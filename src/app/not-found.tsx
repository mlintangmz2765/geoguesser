"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Compass, Home, Search } from "lucide-react";

export default function NotFound() {
    return (
        <div className="min-h-screen bg-[#020617] flex items-center justify-center p-6 overflow-hidden relative">
            {/* Background elements */}
            <div className="absolute top-1/4 -left-20 w-96 h-96 bg-primary/10 rounded-full blur-[120px] animate-pulse" />
            <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-emerald-500/10 rounded-full blur-[120px] animate-pulse delay-1000" />

            <div className="max-w-2xl w-full text-center space-y-8 relative z-10">
                <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", damping: 12 }}
                    className="relative"
                >
                    <div className="text-[12rem] font-black tracking-tighter text-white/5 select-none leading-none">404</div>
                    <div className="absolute inset-0 flex items-center justify-center">
                        <Compass className="w-24 h-24 text-primary animate-spin-slow" />
                    </div>
                </motion.div>

                <div className="space-y-4">
                    <h1 className="text-4xl md:text-5xl font-black tracking-tight text-white uppercase italic">
                        Lokasi Tidak Ditemukan
                    </h1>
                    <p className="text-slate-400 text-lg max-w-md mx-auto font-medium">
                        Sepertinya koordinat yang Anda cari berada di luar jangkauan radar kami. Mari kembali ke markas.
                    </p>
                </div>

                <motion.div
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.2 }}
                    className="flex flex-col sm:flex-row items-center justify-center gap-4"
                >
                    <Link
                        href="/dashboard"
                        className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-4 rounded-2xl font-black transition-all flex items-center gap-3 shadow-xl shadow-primary/20 active:scale-95 w-full sm:w-auto"
                    >
                        <Home className="w-5 h-5" />
                        KE DASHBOARD
                    </Link>
                    <button
                        onClick={() => window.history.back()}
                        className="bg-white/5 hover:bg-white/10 text-white px-8 py-4 rounded-2xl font-black transition-all border border-white/10 flex items-center gap-3 active:scale-95 w-full sm:w-auto"
                    >
                        KEMBALI KE ASAL
                    </button>
                </motion.div>
            </div>
        </div>
    );
}
