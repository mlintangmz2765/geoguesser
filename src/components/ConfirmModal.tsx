"use client";

import React, { useState, createContext, useContext, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmOptions {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
}

interface ConfirmContextType {
    showConfirm: (options: ConfirmOptions) => void;
}

const ConfirmContext = createContext<ConfirmContextType>({ showConfirm: () => { } });

export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
    const [options, setOptions] = useState<ConfirmOptions | null>(null);

    const showConfirm = useCallback((opts: ConfirmOptions) => {
        setOptions(opts);
    }, []);

    const handleCancel = () => {
        setOptions(null);
    };

    const handleConfirm = () => {
        if (options) {
            options.onConfirm();
            setOptions(null);
        }
    };

    return (
        <ConfirmContext.Provider value={{ showConfirm }}>
            {children}
            <AnimatePresence>
                {options && (
                    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-6">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={handleCancel}
                            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 20 }}
                            className="relative w-full max-w-md bg-slate-900/90 border border-white/10 backdrop-blur-xl rounded-3xl shadow-2xl overflow-hidden"
                        >
                            <div className="p-8">
                                <div className="flex items-start gap-4">
                                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center flex-shrink-0">
                                        <AlertTriangle className="w-6 h-6 text-amber-500" />
                                    </div>
                                    <div className="flex-1 pt-1">
                                        <h3 className="text-xl font-black tracking-tight text-white mb-2">{options.title}</h3>
                                        <p className="text-slate-400 text-sm leading-relaxed font-medium">
                                            {options.message}
                                        </p>
                                    </div>
                                    <button
                                        onClick={handleCancel}
                                        className="text-white/20 hover:text-white/60 transition-colors"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="mt-8 flex gap-3">
                                    <button
                                        onClick={handleCancel}
                                        className="flex-1 px-6 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-white font-bold text-sm transition-all border border-white/5 active:scale-95"
                                    >
                                        {options.cancelText || "Batal"}
                                    </button>
                                    <button
                                        onClick={handleConfirm}
                                        className="flex-[1.5] px-6 py-3 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-bold text-sm transition-all shadow-lg shadow-red-500/20 active:scale-95"
                                    >
                                        {options.confirmText || "Hapus"}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </ConfirmContext.Provider>
    );
}
