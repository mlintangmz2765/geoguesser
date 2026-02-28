"use client";

import React, { useEffect, useRef, useState } from "react";

export default function MusicPlayer({ playing = true }: { playing?: boolean }) {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [isMuted, setIsMuted] = useState(true);

    useEffect(() => {
        const savedMusic = localStorage.getItem("game_music_enabled");
        const initialMute = savedMusic !== null ? savedMusic !== "true" : false;
        setIsMuted(initialMute);

        const handleInteraction = () => {
            if (audioRef.current && !isMuted && playing && audioRef.current.paused) {
                audioRef.current.play().catch(() => { });
            }
        };

        window.addEventListener("click", handleInteraction);
        window.addEventListener("touchstart", handleInteraction);

        const handleSettings = (e: any) => {
            if (e.detail.musicEnabled !== undefined) {
                setIsMuted(!e.detail.musicEnabled);
            }
        };
        window.addEventListener("settings-changed", handleSettings);

        return () => {
            window.removeEventListener("settings-changed", handleSettings);
            window.removeEventListener("click", handleInteraction);
            window.removeEventListener("touchstart", handleInteraction);
        };
    }, [isMuted, playing]);

    useEffect(() => {
        if (!audioRef.current) return;

        audioRef.current.muted = isMuted;
        if (!isMuted && playing) {
            audioRef.current.play().catch(error => {
                console.log("Autoplay blocked or playback interrupted:", error);
            });
        } else {
            audioRef.current.pause();
        }
    }, [isMuted, playing]);

    return (
        <audio
            ref={audioRef}
            src="/Deliberate Thought.mp3"
            loop
            style={{ display: "none" }}
        />
    );
}
