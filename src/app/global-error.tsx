"use client";

import { motion } from "framer-motion";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <html>
            <body className="bg-[#020617] text-white min-h-screen flex items-center justify-center p-6">
                <div className="max-w-md w-full text-center space-y-8">
                    <motion.div
                        initial={{ rotate: -10, opacity: 0 }}
                        animate={{ rotate: 0, opacity: 1 }}
                        className="w-20 h-20 bg-yellow-500/10 rounded-2xl flex items-center justify-center mx-auto border border-yellow-500/20"
                    >
                        <AlertTriangle className="w-10 h-10 text-yellow-500" />
                    </motion.div>

                    <div className="space-y-4">
                        <h1 className="text-3xl font-black tracking-tight uppercase">Kerusakan Struktural</h1>
                        <p className="text-slate-400 font-medium">
                            Inti sistem mengalami kegagalan fatal. Kami perlu memuat ulang keseluruhan infrastruktur.
                        </p>
                    </div>

                    <button
                        onClick={() => reset()}
                        className="bg-white text-black px-10 py-4 rounded-2xl font-black transition-all flex items-center justify-center gap-3 w-full hover:bg-slate-200 active:scale-95 shadow-2xl"
                    >
                        <RefreshCw className="w-5 h-5" />
                        REBOOT TOTAL
                    </button>

                    {error.digest && (
                        <p className="text-[10px] font-mono text-white/20 uppercase tracking-[0.3em]">
                            ERR_LOG: {error.digest}
                        </p>
                    )}
                </div>
            </body>
        </html>
    );
}
