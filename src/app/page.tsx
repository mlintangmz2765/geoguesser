"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import GlobeDemo from "@/components/globe-demo";
import { Globe2, LogIn, UserPlus } from "lucide-react";

export default function LandingPage() {
  const [view, setView] = useState<"login" | "register">("login");
  const [formData, setFormData] = useState({ username: "", email: "", password: "", login: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      window.location.href = "/dashboard";
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: formData.login, password: formData.password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      window.location.href = "/dashboard";
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: formData.username, email: formData.email, password: formData.password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      window.location.href = "/dashboard";
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex flex-col md:flex-row bg-[#020617] text-white selection:bg-primary selection:text-white overflow-hidden">
      <div className="relative w-full md:w-[50%] h-[50vh] md:h-screen bg-slate-950/20 overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-full h-full relative">
            <GlobeDemo />
          </div>
        </div>
        <div className="absolute inset-y-0 right-0 w-48 bg-gradient-to-l from-[#020617] to-transparent hidden md:block z-10" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#020617] to-transparent md:hidden z-10" />
      </div>

      <div className="relative w-full md:w-[50%] flex items-center justify-center p-6 md:p-12 z-20 bg-[#020617]">
        <AnimatePresence mode="wait">
          {view === "login" ? (
            <motion.div
              key="login"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="glass max-w-md w-full p-8 md:p-10 rounded-[2.5rem]"
            >
              <div className="flex flex-col items-center mb-8 text-center">
                <div className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center mb-4 border border-primary/30 shadow-inner">
                  <Globe2 className="w-10 h-10 text-primary-foreground" />
                </div>
                <h1 className="text-4xl font-black tracking-tighter bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
                  GeoGuesser
                </h1>
                <p className="text-slate-400 mt-2 font-medium">Tebak lokasi dari Street View!</p>
              </div>

              <form onSubmit={handleLogin} className="space-y-6">
                <div className="space-y-3">
                  <div className="relative group">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Username / Email</label>
                    <input
                      type="text"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-slate-600"
                      placeholder="Masukkan username atau email"
                      value={formData.login}
                      onChange={(e) => setFormData({ ...formData, login: e.target.value })}
                      required
                    />
                  </div>
                  <div className="relative group">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Password</label>
                    <input
                      type="password"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-slate-600"
                      placeholder="••••••••"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-red-400 text-sm font-semibold bg-red-400/10 p-4 rounded-xl border border-red-400/20"
                  >
                    {error}
                  </motion.div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-4 rounded-2xl transition-all shadow-xl shadow-primary/20 active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-2 text-lg"
                >
                  {loading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <LogIn className="w-5 h-5" />}
                  Masuk
                </button>

                <p className="text-center text-sm text-slate-500">
                  Belum punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => setView("register")}
                    className="text-white hover:text-primary transition-colors font-bold"
                  >
                    Daftar Sekarang
                  </button>
                </p>
              </form>
            </motion.div>
          ) : (
            <motion.div
              key="register"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="glass max-w-md w-full p-8 md:p-10 rounded-[2.5rem]"
            >
              <div className="flex flex-col items-center mb-8 text-center">
                <div className="w-16 h-16 bg-primary/20 rounded-2xl flex items-center justify-center mb-4 border border-primary/30 shadow-inner">
                  <Globe2 className="w-10 h-10 text-primary-foreground" />
                </div>
                <h1 className="text-4xl font-black tracking-tighter bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
                  GeoGuesser
                </h1>
                <p className="text-slate-400 mt-2 font-medium">Buat akun untuk mulai bermain</p>
              </div>

              <form onSubmit={handleRegister} className="space-y-5">
                <div className="space-y-3">
                  <div className="relative group">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Username</label>
                    <input
                      type="text"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-slate-600"
                      placeholder="Username"
                      value={formData.username}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                      required
                    />
                  </div>
                  <div className="relative group">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Email</label>
                    <input
                      type="email"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-slate-600"
                      placeholder="email@contoh.com"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="relative group">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1 block">Password</label>
                    <input
                      type="password"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-3.5 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all placeholder:text-slate-600"
                      placeholder="Min. 6 karakter"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-red-400 text-sm font-semibold bg-red-400/10 p-4 rounded-xl border border-red-400/20"
                  >
                    {error}
                  </motion.div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-4 rounded-2xl transition-all shadow-xl shadow-primary/20 active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-2 text-lg"
                >
                  {loading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <UserPlus className="w-5 h-5" />}
                  Daftar
                </button>

                <p className="text-center text-sm text-slate-500">
                  Sudah punya akun?{" "}
                  <button
                    type="button"
                    onClick={() => setView("login")}
                    className="text-white hover:text-primary transition-colors font-bold"
                  >
                    Masuk
                  </button>
                </p>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
