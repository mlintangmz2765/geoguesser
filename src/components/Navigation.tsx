"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Globe2,
    LayoutDashboard,
    Trophy,
    History,
    LogOut,
    Menu,
    X,
    User
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function Navigation() {
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    const [user, setUser] = useState<any>(null);

    useEffect(() => {
        const storedUser = localStorage.getItem("user");
        if (storedUser) setUser(JSON.parse(storedUser));
    }, []);

    if (pathname === "/") return null;

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.href = "/";
    };

    const navItems = [
        { label: "Dashboard", href: "/dashboard", icon: <LayoutDashboard className="w-5 h-5" /> },
        { label: "Leaderboard", href: "/leaderboard", icon: <Trophy className="w-5 h-5" /> },
        { label: "Riwayat", href: "/dashboard#history", icon: <History className="w-5 h-5" /> },
    ];

    return (
        <nav className="fixed top-0 left-0 right-0 z-[1000] bg-[#020617]/80 backdrop-blur-xl border-b border-white/10">
            <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
                <Link href="/dashboard" className="flex items-center gap-3 group">
                    <img src="/geoguesser.png" alt="GeoGuesser" className="w-10 h-10 rounded-xl group-hover:scale-110 transition-transform" />
                    <span className="text-xl font-black tracking-tighter">GeoGuesser</span>
                </Link>

                <div className="hidden md:flex items-center gap-8">
                    {navItems.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`flex items-center gap-2 font-bold text-sm transition-colors ${pathname === item.href ? "text-white" : "text-slate-400 hover:text-white"
                                }`}
                        >
                            {item.icon}
                            {item.label}
                        </Link>
                    ))}

                    <div className="h-6 w-px bg-white/10" />

                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-3 bg-white/5 px-4 py-2 rounded-xl border border-white/10">
                            <User className="w-4 h-4 text-slate-500" />
                            <span className="text-sm font-bold text-slate-200">{user?.username || "Pemain"}</span>
                        </div>
                        <button
                            onClick={handleLogout}
                            className="text-slate-400 hover:text-red-400 transition-colors p-2"
                            title="Logout"
                        >
                            <LogOut className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                <button
                    className="md:hidden text-slate-400"
                    onClick={() => setIsOpen(!isOpen)}
                >
                    {isOpen ? <X className="w-8 h-8" /> : <Menu className="w-8 h-8" />}
                </button>
            </div>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="md:hidden bg-[#020617]/95 backdrop-blur-xl border-b border-white/10 overflow-hidden"
                    >
                        <div className="p-6 space-y-4">
                            {navItems.map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setIsOpen(false)}
                                    className={`flex items-center gap-4 py-3 px-4 rounded-xl font-bold ${pathname === item.href ? "bg-primary/20 text-white" : "text-slate-400"
                                        }`}
                                >
                                    {item.icon}
                                    {item.label}
                                </Link>
                            ))}
                            <div className="pt-4 border-t border-white/10">
                                <button
                                    onClick={handleLogout}
                                    className="flex items-center gap-4 py-3 px-4 rounded-xl font-bold text-red-400 w-full"
                                >
                                    <LogOut className="w-5 h-5" />
                                    Logout
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </nav>
    );
}
