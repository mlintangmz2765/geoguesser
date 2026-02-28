"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Globe,
    MapPin,
    Search,
    ArrowRight,
    ChevronRight,
    Check,
    Play,
    LayoutGrid,
    Map as MapIcon,
    Flag,
    Layers,
    Sparkles
} from "lucide-react";

export type RegionType = "global" | "continent" | "subcontinent" | "country" | "province" | "city";

interface Region { id: number; name: string; }
interface Subregion { id: number; name: string; region_id: number; }
interface Country { id: number; name: string; iso2: string; emoji: string; region_id: number; subregion_id: number; }
interface State { id: number; name: string; iso2: string; country_code: string; }
interface City { id: number; name: string; state_code: string; }

interface RegionPickerProps {
    onSelect: (selection: {
        region_type: string;
        region_value: string;
        countryIso?: string;
        stateIso?: string;
        total_rounds: number;
        hints_enabled: boolean;
    }) => void;
    creating: boolean;
    buttonLabel?: string;
}

export default function RegionPicker({ onSelect, creating, buttonLabel = "MULAI PERMAINAN" }: RegionPickerProps) {
    const [activeTab, setActiveTab] = useState<RegionType>("global");
    const [totalRounds, setTotalRounds] = useState(5);
    const [hintsEnabled, setHintsEnabled] = useState<boolean>(() => {
        if (typeof window !== "undefined") {
            const saved = localStorage.getItem("game_hints_enabled");
            return saved !== null ? saved === "true" : true;
        }
        return true;
    });
    const [continents, setContinents] = useState<Region[]>([]);
    const [subcontinents, setSubcontinents] = useState<Subregion[]>([]);
    const [countries, setCountries] = useState<Country[]>([]);
    const [allCountries, setAllCountries] = useState<Country[]>([]);
    const [states, setStates] = useState<State[]>([]);
    const [cities, setCities] = useState<City[]>([]);

    const [selectedContinent, setSelectedContinent] = useState<Region | null>(null);
    const [selectedSubcontinent, setSelectedSubcontinent] = useState<Subregion | null>(null);
    const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
    const [selectedState, setSelectedState] = useState<State | null>(null);
    const [selectedCity, setSelectedCity] = useState<City | null>(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadContinents();
        loadAllCountries();
    }, []);

    const loadContinents = async () => {
        try {
            const res = await fetch("/api/regions/continents");
            const data = await res.json();
            if (Array.isArray(data)) setContinents(data);
        } catch (err) { console.error("Load continents error:", err); }
    };

    const loadAllCountries = async () => {
        try {
            const res = await fetch("/api/regions/countries");
            const data = await res.json();
            if (Array.isArray(data)) {
                setAllCountries(data);
                setCountries(data);
            }
        } catch (err) { console.error("Load countries error:", err); }
    };

    const loadSubcontinents = async (regionId: number) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/regions/subregions?region_id=${regionId}`);
            const data = await res.json();
            if (Array.isArray(data)) setSubcontinents(data);
        } catch (err) { console.error("Load subcontinents error:", err); }
        finally { setLoading(false); }
    };

    const loadStates = async (ciso: string) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/regions/states/${ciso}`);
            const data = await res.json();
            if (Array.isArray(data)) setStates(data);
            else setStates([]);
        } catch (err) { console.error("Load states error:", err); }
        finally { setLoading(false); }
    };

    const loadCities = async (ciso: string, siso: string) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/regions/cities/${ciso}/${siso}`);
            const data = await res.json();
            if (Array.isArray(data)) setCities(data);
            else setCities([]);
        } catch (err) { console.error("Load cities error:", err); }
        finally { setLoading(false); }
    };

    const loadCountryCities = async (ciso: string) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/regions/cities/${ciso}`);
            const data = await res.json();
            if (Array.isArray(data)) setCities(data);
            else setCities([]);
        } catch (err) { console.error("Load country cities error:", err); }
        finally { setLoading(false); }
    };

    const handleContinentSelect = (continent: Region) => {
        setSelectedContinent(continent);
        setSelectedSubcontinent(null);
        setSelectedCountry(null);
        setSelectedState(null);
        setSelectedCity(null);
        setSubcontinents([]);
        setCountries(allCountries.filter(c => c.region_id === continent.id));
        setSearchQuery("");
        loadSubcontinents(continent.id);
        setActiveTab("subcontinent");
    };

    const handleSubcontinentSelect = (sub: Subregion) => {
        setSelectedSubcontinent(sub);
        setSelectedCountry(null);
        setSelectedState(null);
        setSelectedCity(null);
        setCountries(allCountries.filter(c => c.subregion_id === sub.id));
        setSearchQuery("");
        setActiveTab("country");
    };

    const handleCountrySelect = (country: Country) => {
        setSelectedCountry(country);
        setSelectedState(null);
        setSelectedCity(null);
        setStates([]);
        setCities([]);
        setSearchQuery("");
        loadStates(country.iso2);
        setActiveTab("province");
    };

    const handleStateSelect = (state: State) => {
        setSelectedState(state);
        setSelectedCity(null);
        setCities([]);
        setSearchQuery("");
        if (selectedCountry) loadCities(selectedCountry.iso2, state.iso2);
        setActiveTab("city");
    };

    const handleCitySelect = (city: City) => setSelectedCity(city);

    const switchTab = (tab: RegionType) => {
        setActiveTab(tab);
        setSearchQuery("");
    };

    const handleFinalSelect = () => {
        let region_type = "global";
        let region_value = "global";

        if (selectedCity) {
            region_type = "city";
            region_value = selectedCity.name;
        } else if (selectedState) {
            region_type = "province";
            region_value = selectedState.name;
        } else if (selectedCountry) {
            region_type = "country";
            region_value = selectedCountry.name;
        } else if (selectedSubcontinent) {
            region_type = "subcontinent";
            region_value = selectedSubcontinent.name;
        } else if (selectedContinent) {
            region_type = "continent";
            region_value = selectedContinent.name;
        }

        onSelect({
            region_type,
            region_value,
            countryIso: selectedCountry?.iso2,
            stateIso: selectedState?.iso2,
            total_rounds: totalRounds,
            hints_enabled: hintsEnabled
        });
    };

    const q = searchQuery.toLowerCase();
    const filteredContinents = continents.filter(c => c.name.toLowerCase().includes(q));
    const filteredSubcontinents = subcontinents.filter(s => s.name.toLowerCase().includes(q));
    const filteredCountries = countries.filter(c => c.name.toLowerCase().includes(q));
    const filteredStates = states.filter(s => s.name.toLowerCase().includes(q));
    const filteredCities = cities.filter(c => c.name.toLowerCase().includes(q));

    const breadcrumbs = [
        { label: selectedContinent?.name || "Benua", active: !!selectedContinent },
        { label: selectedSubcontinent?.name || "Subbenua", active: !!selectedSubcontinent },
        { label: selectedCountry ? `${selectedCountry.emoji} ${selectedCountry.name}` : "Negara", active: !!selectedCountry },
        { label: selectedState?.name || "Provinsi", active: !!selectedState },
        { label: selectedCity?.name || "Kota", active: !!selectedCity },
    ];

    const currentSelection = selectedCity?.name || selectedState?.name || selectedCountry?.name || selectedSubcontinent?.name || selectedContinent?.name || "Seluruh Dunia";

    return (
        <div className="bg-white/5 border border-white/10 rounded-[3rem] overflow-hidden">
            <div className="flex border-b border-white/10 bg-black/20 p-1.5 overflow-x-auto no-scrollbar">
                <TabButton active={activeTab === "global"} onClick={() => switchTab("global")} label="Global" icon={<Globe className="w-4 h-4" />} />
                <TabButton active={activeTab === "continent"} onClick={() => switchTab("continent")} label="Benua" icon={<Layers className="w-4 h-4" />} />
                <TabButton active={activeTab === "subcontinent"} onClick={() => switchTab("subcontinent")} label="Subbenua" icon={<LayoutGrid className="w-4 h-4" />} />
                <TabButton active={activeTab === "country"} onClick={() => switchTab("country")} label="Negara" icon={<Flag className="w-4 h-4" />} />
                <TabButton active={activeTab === "province"} onClick={() => switchTab("province")} label="Provinsi" icon={<MapPin className="w-4 h-4" />} />
                <TabButton active={activeTab === "city"} onClick={() => switchTab("city")} label="Kota" icon={<MapPin className="w-3.5 h-3.5" />} />
            </div>

            <div className="p-6 md:p-10 space-y-6">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 bg-black/20 p-3 rounded-xl border border-white/10 overflow-x-auto no-scrollbar">
                    <span className="text-white shrink-0">🌍 Dunia</span>
                    {breadcrumbs.map((b, i) => (
                        <React.Fragment key={i}>
                            <ChevronRight className="w-3 h-3 shrink-0" />
                            <span className={`shrink-0 ${b.active ? "text-white" : ""}`}>{b.label}</span>
                        </React.Fragment>
                    ))}
                </div>

                {activeTab !== "global" && (
                    <div className="relative group">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-primary transition-colors" />
                        <input
                            type="text"
                            placeholder={`Cari ${activeTab === "continent" ? "Benua" : activeTab === "subcontinent" ? "Subbenua" : activeTab === "country" ? "Negara" : activeTab === "province" ? "Provinsi" : "Kota"}...`}
                            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-14 pr-6 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all font-medium placeholder:text-slate-600"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                )}

                <div className="min-h-[400px]">
                    <AnimatePresence mode="wait">
                        {activeTab === "global" ? (
                            <motion.div key="global" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col items-center justify-center h-full py-10 space-y-6">
                                <div className="relative">
                                    <div className="w-32 h-32 bg-primary/10 rounded-full flex items-center justify-center animate-pulse">
                                        <Globe className="w-16 h-16 text-primary" />
                                    </div>
                                    <div className="absolute inset-x-0 -bottom-4 bg-primary text-primary-foreground px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest text-center shadow-lg">Aktif</div>
                                </div>
                                <div className="text-center">
                                    <h3 className="text-2xl font-bold mb-2">Mode Seluruh Dunia</h3>
                                    <p className="text-slate-400 max-w-sm mx-auto">Anda akan ditempatkan secara acak di manapun di permukaan bumi.</p>
                                </div>
                            </motion.div>
                        ) : (
                            <motion.div key={activeTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                                {loading ? (
                                    <div className="col-span-full flex flex-col items-center justify-center py-20 gap-4">
                                        <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                                        <span className="text-slate-500 font-bold uppercase tracking-widest text-xs">Memuat Data...</span>
                                    </div>
                                ) : (
                                    <>
                                        {activeTab === "continent" && filteredContinents.map(c => (
                                            <OptionButton key={c.id} label={c.name} selected={selectedContinent?.id === c.id} onClick={() => handleContinentSelect(c)} />
                                        ))}
                                        {activeTab === "subcontinent" && (
                                            selectedContinent ? (
                                                filteredSubcontinents.length > 0 ? filteredSubcontinents.map(s => (
                                                    <OptionButton key={s.id} label={s.name} selected={selectedSubcontinent?.id === s.id} onClick={() => handleSubcontinentSelect(s)} />
                                                )) : <EmptyState message="Tidak ada data subbenua." />
                                            ) : <EmptyState message="Pilih benua terlebih dahulu." italic />
                                        )}
                                        {activeTab === "country" && (
                                            filteredCountries.length > 0 ? filteredCountries.map(c => (
                                                <OptionButton key={c.iso2} label={`${c.emoji} ${c.name}`} selected={selectedCountry?.iso2 === c.iso2} onClick={() => handleCountrySelect(c)} />
                                            )) : <EmptyState message="Tidak ada negara ditemukan." />
                                        )}
                                        {activeTab === "province" && (
                                            selectedCountry ? (
                                                filteredStates.length > 0 ? filteredStates.map(s => (
                                                    <OptionButton key={s.id} label={s.name} selected={selectedState?.id === s.id} onClick={() => handleStateSelect(s)} />
                                                )) : (
                                                    <div className="col-span-full flex flex-col items-center justify-center py-10 gap-6">
                                                        <div className="text-slate-500 font-bold text-center">Tidak ada data provinsi untuk negara ini.</div>
                                                        <button onClick={() => { loadCountryCities(selectedCountry.iso2); setActiveTab("city"); }} className="bg-primary/20 hover:bg-primary/30 text-primary px-8 py-3 rounded-xl font-black text-sm transition-all">
                                                            LIHAT SEMUA KOTA LANGSUNG
                                                        </button>
                                                    </div>
                                                )
                                            ) : <EmptyState message="Pilih negara terlebih dahulu." italic />
                                        )}
                                        {activeTab === "city" && (
                                            (selectedState || (selectedCountry && cities.length > 0)) ? (
                                                filteredCities.length > 0 ? filteredCities.map(c => (
                                                    <OptionButton key={`${c.name}-${c.state_code}`} label={c.name} selected={selectedCity?.name === c.name} onClick={() => handleCitySelect(c)} />
                                                )) : <EmptyState message="Tidak ada kota ditemukan." />
                                            ) : <EmptyState message={selectedCountry ? "Pilih provinsi terlebih dahulu." : "Pilih negara dan provinsi terlebih dahulu."} italic />
                                        )}
                                    </>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            <div className="bg-white/5 border-t border-white/10 p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="bg-black/40 px-6 py-3 rounded-2xl border border-slate-700/50">
                        <span className="text-slate-500 font-bold text-xs uppercase tracking-widest mr-3">Region:</span>
                        <span className="text-white font-black text-lg">{currentSelection}</span>
                    </div>

                    <div className="flex items-center gap-2 bg-black/40 p-1.5 rounded-2xl border border-slate-700/50">
                        <span className="text-slate-500 font-bold text-[10px] uppercase tracking-widest px-3">Ronde:</span>
                        {[3, 5, 10].map((r) => (
                            <button
                                key={r}
                                onClick={() => setTotalRounds(r)}
                                className={`w-10 h-10 rounded-xl font-black transition-all ${totalRounds === r ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20 scale-110" : "hover:bg-white/5 text-slate-500"}`}
                            >
                                {r}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-col gap-2">
                        <div
                            onClick={() => {
                                const newState = !hintsEnabled;
                                setHintsEnabled(newState);
                                localStorage.setItem("game_hints_enabled", String(newState));
                                window.dispatchEvent(new CustomEvent("settings-changed", {
                                    detail: { hintsEnabled: newState }
                                }));
                            }}
                            className={`flex items-center justify-between gap-4 px-6 py-3 rounded-2xl border transition-all cursor-pointer group ${hintsEnabled ? "bg-emerald-500/10 border-emerald-500/30" : "bg-black/40 border-slate-700/50 hover:border-slate-600"}`}
                            title="Aktifkan bantuan petunjuk Pemandu"
                        >
                            <div className="flex items-center gap-3">
                                <Sparkles className={`w-5 h-5 ${hintsEnabled ? "text-emerald-400" : "text-slate-600"}`} />
                                <div className="flex flex-col text-left">
                                    <span className={`text-[10px] font-black uppercase tracking-widest ${hintsEnabled ? "text-emerald-400" : "text-slate-500"}`}>Pemandu</span>
                                    {hintsEnabled && <span className="text-[8px] font-bold text-emerald-500/60 uppercase tracking-tighter">-30% Skor</span>}
                                </div>
                            </div>
                            <div className={`w-12 h-6 rounded-full p-1 relative transition-all ${hintsEnabled ? "bg-emerald-500" : "bg-slate-700"}`}>
                                <motion.div
                                    animate={{ x: hintsEnabled ? 24 : 0 }}
                                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                    className="w-4 h-4 bg-white rounded-full shadow-sm"
                                />
                            </div>
                        </div>
                        {hintsEnabled && (
                            <motion.p
                                initial={{ opacity: 0, y: -5 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="text-[9px] text-emerald-500/70 font-bold px-2 italic text-center md:text-left"
                            >
                                * Menggunakan petunjuk akan mengurangi skor ronde sebesar 30%.
                            </motion.p>
                        )}
                    </div>
                </div>
                <button
                    onClick={handleFinalSelect}
                    disabled={creating}
                    className="w-full md:w-auto bg-primary hover:bg-primary/90 text-primary-foreground px-12 py-5 rounded-[1.5rem] font-black text-xl flex items-center justify-center gap-4 transition-all shadow-2xl shadow-primary/30 active:scale-95 disabled:opacity-50"
                >
                    {creating ? <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin" /> : <Play className="w-6 h-6 fill-current" />}
                    {buttonLabel}
                    <ArrowRight className="w-6 h-6" />
                </button>
            </div>
        </div>
    );
}

function TabButton({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon: React.ReactNode }) {
    return (
        <button
            onClick={onClick}
            className={`flex items-center gap-2 px-5 py-3.5 font-black uppercase tracking-widest text-[11px] transition-all relative border-r border-white/10 last:border-0 hover:bg-white/5 shrink-0 ${active ? "text-white bg-primary/20" : "text-slate-500"}`}
        >
            {icon}
            {label}
            {active && <motion.div layoutId="tab-underline" className="absolute bottom-0 inset-x-0 h-1 bg-primary" />}
        </button>
    );
}

function OptionButton({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className={`p-4 rounded-xl border font-bold text-left transition-all flex items-center justify-between group ${selected ? "bg-primary/20 border-primary text-white" : "bg-white/5 border-white/10 text-slate-400 hover:border-white/20 hover:text-white"}`}
        >
            <span className="truncate">{label}</span>
            {selected ? (
                <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center shrink-0 ml-2">
                    <Check className="w-3 h-3 text-primary-foreground stroke-[4px]" />
                </div>
            ) : (
                <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
            )}
        </button>
    );
}

function EmptyState({ message, italic }: { message: string; italic?: boolean }) {
    return <div className={`col-span-full text-center py-10 text-slate-500 font-bold ${italic ? "italic" : ""}`}>{message}</div>;
}
