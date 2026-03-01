"use client";

import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

export const getSocket = (token: string) => {
    if (!socket) {
        let socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3001";

        if (typeof window !== 'undefined' && !socketUrl.startsWith('http')) {
            const protocol = window.location.protocol;
            socketUrl = `${protocol}//${socketUrl}`;
        }

        socket = io(socketUrl, {
            auth: { token },
            transports: ['polling', 'websocket']
        });
    }
    return socket;
};

export const disconnectSocket = () => {
    if (socket) {
        socket.disconnect();
        socket = null;
    }
};
