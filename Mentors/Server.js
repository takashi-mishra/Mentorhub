const dotenv = require('dotenv');
dotenv.config();
const http = require('http');
const { Server } = require('socket.io');
const app = require('./Src/app'); 
const DatabaseConnection = require('./SRC/Database/DB');
const initializeSocketHandlers = require('./Src/socket/mentor.socket');

DatabaseConnection();

const port = process.env.PORT || 8000;
const server = http.createServer(app);

/**
 * ╔════════════════════════════════════════════╗
 * ║       SOCKET.IO INITIALIZATION              ║
 * ║   Real-Time Chat & Video Call System        ║
 * ╚════════════════════════════════════════════╝
 */

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  reconnectionAttempts: 5,
});

// Initialize comprehensive socket handlers
initializeSocketHandlers(io);

server.listen(port, () => {
  console.log(`🚀 Mentor Server running on port ${port}`);
  console.log(`📡 Socket.IO ready for real-time communications`);
});