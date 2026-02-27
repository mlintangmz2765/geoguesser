"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import { AlertCircle, RefreshCcw, Home } from "lucide-react";

export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <div className="min-h-screen bg-[#020617] flex items-center justify-center p-6 relative overflow-hidden">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-red-500/5 rounded-full blur-[150px]" />

            <div className="max-w-xl w-full text-center space-y-8 relative z-10">
                <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="w-24 h-24 bg-red-500/10 border border-red-500/20 rounded-3xl flex items-center justify-center mx-auto"
                >
                    <AlertCircle className="w-12 h-12 text-red-500" />
                </motion.div>

                <div className="space-y-4">
                    <h1 className="text-4xl font-black tracking-tight text-white uppercase italic">Sinyal Terputus!</h1>
                    <p className="text-slate-400 text-lg font-medium">
                        Terjadi gangguan transmisi atau sistem mengalami beban berlebih. Jangan khawatir, unit cadangan sedang disiapkan.
                    </p>
                    {error.digest && (
                        <div className="text-[10px] font-mono text-white/20 uppercase tracking-widest mt-4">
                            ID Sinyal: {error.digest}
                        </div>
                    )}
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                    <button
                        onClick={() => reset()}
                        className="bg-primary hover:bg-primary/90 text-primary-foreground px-8 py-4 rounded-2xl font-black transition-all flex items-center gap-3 shadow-xl shadow-primary/20 active:scale-95 w-full sm:w-auto"
                    >
                        <RefreshCcw className="w-5 h-5" />
                        MUAT ULANG SISTEM
                    </button>
                    <button
                        onClick={() => window.location.href = "/dashboard"}
                        className="bg-white/5 hover:bg-white/10 text-white px-8 py-4 rounded-2xl font-black transition-all border border-white/10 flex items-center gap-3 active:scale-95 w-full sm:w-auto"
                    >
                        <Home className="w-5 h-5" />
                        PANGKALAN UTAMA
                    </button>
                </div>
            </div>
        </div>
    );
}
