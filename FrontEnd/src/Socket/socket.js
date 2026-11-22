import { io } from "socket.io-client";

/**
 * ╔═══════════════════════════════════════════════════════════╗
 * ║     SOCKET.IO CLIENT CONFIGURATION                        ║
 * ║   Real-Time Chat & Communication Client Setup             ║
 * ╚═══════════════════════════════════════════════════════════╝
 */

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:8000";

const socket = io(SOCKET_URL, {
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  reconnectionAttempts: 5,
  transports: ["websocket", "polling"],
  autoConnect: true, // Auto-connect on first use
});

/**
 * Socket Event Listeners & Error Handling
 */

socket.on("connect", () => {
  console.log("✅ Socket connected:", socket.id);
});

socket.on("connect_error", (error) => {
  console.error("❌ Socket connection error:", error.message);
});

socket.on("disconnect", (reason) => {
  console.log("👋 Socket disconnected:", reason);
});

socket.on("error", (error) => {
  console.error("⚠️ Socket error:", error);
});

export default socket;
