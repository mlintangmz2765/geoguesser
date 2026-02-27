"use client";

import React from "react";
import { Compass as CompassIcon } from "lucide-react";
import { motion } from "framer-motion";

interface CompassProps {
    heading: number;
}

export default function Compass({ heading }: CompassProps) {
    return (
        <div className="relative w-16 h-16 bg-black/60 backdrop-blur-md rounded-full border border-white/20 flex items-center justify-center shadow-2xl">
            <div className="absolute inset-2 border border-white/5 rounded-full" />

            <div className="absolute top-1 text-[8px] font-black text-white/40">N</div>
            <div className="absolute right-1 text-[8px] font-black text-white/40">E</div>
            <div className="absolute bottom-1 text-[8px] font-black text-white/40">S</div>
            <div className="absolute left-1 text-[8px] font-black text-white/40">W</div>

            <motion.div
                animate={{ rotate: -heading }}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                className="relative w-full h-full flex items-center justify-center"
            >
                <div className="w-1 h-8 bg-gradient-to-t from-transparent via-red-500 to-red-500 rounded-full absolute -top-1" />
                <div className="w-1 h-8 bg-gradient-to-b from-transparent via-slate-400 to-slate-400 rounded-full absolute -bottom-1" />
                <div className="w-2 h-2 bg-white rounded-full z-10 shadow-sm" />
            </motion.div>
        </div>
    );
}
