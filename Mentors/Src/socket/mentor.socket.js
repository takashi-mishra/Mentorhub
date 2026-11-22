const Message = require("../Models/message.model");
const CallSession = require("../Models/CallSession");
const Mentor = require("../Models/mentor.model");

/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║         REAL-TIME CHAT & COMMUNICATION SYSTEM                  ║
 * ║    Production-Grade Socket.IO Event Handlers                   ║
 * ║    Handles: Chat, Typing, Calls, Online Status                ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

// Global state management
const onlineUsers = new Map(); // userId/mentorId -> { socketId, role, mentorDetails }
const activeChatRooms = new Map(); // chatRoomId -> { userId, mentorId, createdAt }
const typingUsers = new Map(); // chatRoomId -> [userId1, userId2]

// NOTE: Helper to resolve a target identifier (userId or socketId) to an active socket
// ID will be defined inside the socket handler where `io` is available.

/**
 * Socket.IO Event Handlers Module
 * @param {Server} io - Socket.io server instance
 */
module.exports = (io) => {
  // Helper for resolving target socket IDs (accepts either a userId or a socketId)
  const resolveSocketId = (target) => {
    if (!target) return null;

    // If the target is a userId, lookup the corresponding socketId
    const userData = onlineUsers.get(target);
    if (userData && userData. socketId) {
      return userData.socketId;
    }

    // Otherwise, if the target is already a socketId and connected, use it
    if (io?.sockets?.sockets?.has && io.sockets.sockets.has(target)) {
      return target;
    }

    // Debug: log missing socket presence
    console.warn(`⚠️ resolveSocketId: unable to resolve target (${target}). connected sockets: ${io?.sockets?.sockets?.size || 0}`);
    return null;
  };

  io.on("connection", (socket) => {
    const socketId = socket.id;
    console.log(`✅ User connected: ${socketId}`);

    /**
     * ═══════════════════════════════════════════════════════════
     *    1. USER/MENTOR AUTHENTICATION & ONLINE STATUS
     * ═══════════════════════════════════════════════════════════
     */

    /**
     * User/Mentor joins the system
     * Event: 'user_join' or 'mentor_join'
     * Data: { userId, role: 'user'|'mentor', mentorName?, mentorImage? }
     */
    socket.on("user_join", (data) => {
      const { userId, role = "user" } = data;
      
      onlineUsers.set(userId, {
        socketId,
        role,
        data,
        connectTime: new Date(),
      });

      socket.userId = userId;
      socket.userRole = role;
      socket.join(userId); // User-specific room for notifications

      console.log(`👤 ${role.toUpperCase()} ${userId} came online`);
      console.log(`📊 Active users: ${onlineUsers.size}`);

      // Broadcast mentor online status
      if (role === "mentor") {
        io.emit("mentor_online_status", {
          mentorId: userId,
          status: "online",
          timestamp: new Date(),
        });
      }
    });

    /**
     * Mentor join event (treated same as user_join)
     * Data: { userId, role: 'mentor', mentorName?, mentorImage? }
     */
    socket.on("mentor_join", (data) => {
      const { userId, role = "mentor" } = data;

      console.log(`\n👤 MENTOR JOIN EVENT`);
      console.log(`   Mentor ID: ${userId}`);
      console.log(`   Role: ${role}`);
      console.log(`   Socket ID: ${socket.id}`);

      onlineUsers.set(userId, {
        socketId,
        role,
        data,
        connectTime: new Date(),
      });

      socket.userId = userId;
      socket.userRole = role;
      socket.join(userId);

      console.log(`   ✅ Mentor registered in onlineUsers`);
      console.log(`   📊 Total active users: ${onlineUsers.size}`);
      console.log(`   📊 Current online keys: [${Array.from(onlineUsers.keys()).join(", ")}]`);
      console.log(`\n`);

      // Broadcast mentor online status
      io.emit("mentor_online_status", {
        mentorId: userId,
        status: "online",
        timestamp: new Date(),
      });
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    2. CHAT ROOM MANAGEMENT
     * ═══════════════════════════════════════════════════════════
     */

    /**
     * User initiates chat with mentor
     * Event: 'join_chat'
     * Data: { userId, mentorId, userName, mentorName }
     */
    socket.on("join_chat", async (data) => {
      try {
        const { userId, mentorId, userName, mentorName } = data;

        // debugging information
        console.log("🔍 join_chat received", data);
        console.log("🐾 current onlineUsers keys", Array.from(onlineUsers.keys()));

        // Create unique chat room ID
        const chatRoomId = [userId, mentorId].sort().join("-");

        // Check if mentor is online
        const mentorOnline = onlineUsers.get(mentorId);
        console.log("mentorOnline lookup result", mentorOnline);

        if (!mentorOnline) {
          socket.emit("mentor_offline", {
            message: "Mentor is currently offline",
            mentorId,
          });
          return;
        }

        // Register chat room
        activeChatRooms.set(chatRoomId, {
          userId,
          mentorId,
          createdAt: new Date(),
          messageCount: 0,
        });

        // Join both users to the room
        socket.join(chatRoomId);
        socket.chatRoomId = chatRoomId;

        console.log(`💬 Chat room created: ${chatRoomId}`);

        // Notify both participants
        io.to(chatRoomId).emit("chat_room_joined", {
          chatRoomId,
          participants: [
            { id: userId, name: userName, role: "user" },
            { id: mentorId, name: mentorName, role: "mentor" },
          ],
          timestamp: new Date(),
        });

        // Send notification to mentor
        io.to(mentorId).emit("chat_request", {
          userId,
          userName,
          chatRoomId,
          timestamp: new Date(),
        });
      } catch (error) {
        console.error("❌ join_chat error:", error.message);
        socket.emit("error", { message: "Failed to join chat" });
      }
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    3. MESSAGE HANDLING
     * ═══════════════════════════════════════════════════════════
     */

    /**
     * Send message in real-time
     * Event: 'send_message'
     * Data: { chatRoomId, senderId, receiverId, senderRole, message, senderName }
     */
    socket.on("send_message", async (data) => {
      try {
        const {
          chatRoomId,
          senderId,
          receiverId,
          senderRole,
          message,
          senderName,
        } = data;

        // Create message object
        const messageData = {
          senderId,
          receiverId,
          senderRole,
          message,
          timestamp: new Date(),
          chatRoomId,
        };

        // Save to database
        const savedMessage = await Message.create({
          senderId,
          receiverId,
          senderRole,
          message,
        });

        // Broadcast to room
        io.to(chatRoomId).emit("receive_message", {
          _id: savedMessage._id,
          ...messageData,
          isSaved: true,
        });

        // Update room stats
        const room = activeChatRooms.get(chatRoomId);
        if (room) {
          room.messageCount++;
          room.lastMessageTime = new Date();
        }

        console.log(`💌 Message sent in ${chatRoomId}`);
      } catch (error) {
        console.error("❌ send_message error:", error.message);
        socket.emit("error", { message: "Failed to send message" });
      }
    });

    /**
     * Request message history
     * Event: 'load_message_history'
     * Data: { senderId, receiverId }
     */
    socket.on("load_message_history", async (data) => {
      try {
        const { senderId, receiverId } = data;

        const messages = await Message.find({
          $or: [
            { senderId, receiverId },
            { senderId: receiverId, receiverId: senderId },
          ],
        })
          .sort({ createdAt: 1 })
          .limit(50); // Last 50 messages

        socket.emit("message_history", {
          messages,
          count: messages.length,
        });

        console.log(`📚 Loaded ${messages.length} messages`);
      } catch (error) {
        console.error("❌ load_message_history error:", error.message);
        socket.emit("error", { message: "Failed to load history" });
      }
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    4. TYPING INDICATOR
     * ═══════════════════════════════════════════════════════════
     */

    socket.on("user_typing", (data) => {
      const { chatRoomId, userId, userName, isTyping } = data;

      if (!typingUsers.has(chatRoomId)) {
        typingUsers.set(chatRoomId, []);
      }

      const typingList = typingUsers.get(chatRoomId);

      if (isTyping) {
        if (!typingList.includes(userId)) {
          typingList.push(userId);
        }
      } else {
        const index = typingList.indexOf(userId);
        if (index > -1) {
          typingList.splice(index, 1);
        }
      }

      // Broadcast typing status
      io.to(chatRoomId).emit("typing_status", {
        chatRoomId,
        typingUsers: typingList,
        typingList: typingList.map((id) => {
          const user = onlineUsers.get(id);
          return { id, role: user?.role };
        }),
      });
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    5. CALL/VIDEO CALL HANDLING
     * ═══════════════════════════════════════════════════════════
     */

    /**
     * Initiate call from user to mentor
     * Supports: voice, video, screen-share
     */
    socket.on("initiate_call", async (data) => {
      try {
        const { userId, mentorId, callType, roomId, userName, mentorName } =
          data;

        // Log call in database
        const callSession = await CallSession.create({
          userId,
          userName,
          mentorId,
          callType: callType || "voice", // video, voice, chat
          roomId,
          callStatus: "initiated",
        });

        // Get mentor socket and notify
        const mentorSocket = onlineUsers.get(mentorId);

        if (mentorSocket) {
          io.to(mentorId).emit("incoming_call", {
            callId: callSession._id,
            userId,
            userName,
            callType,
            roomId,
            timestamp: new Date(),
          });
          console.log(`📞 Call initiated from ${userId} to ${mentorId}`);
        } else {
          // Mentor offline
          await CallSession.findByIdAndUpdate(callSession._id, {
            callStatus: "missed",
          });

          socket.emit("call_failed", {
            message: "Mentor is offline",
            callId: callSession._id,
          });
        }
      } catch (error) {
        console.error("❌ initiate_call error:", error.message);
        socket.emit("error", { message: "Call initiation failed" });
      }
    });

    /**
     * Mentor accepts incoming call
     */
    socket.on("accept_call", async (data) => {
      try {
        const { callId, mentorId, userId } = data;

        await CallSession.findByIdAndUpdate(callId, {
          callStatus: "accepted",
        });

        // Notify user
        io.to(userId).emit("call_accepted", {
          callId,
          mentorId,
          timestamp: new Date(),
        });

        console.log(`✅ Call accepted: ${callId}`);
      } catch (error) {
        console.error("❌ accept_call error:", error.message);
      }
    });

    /**
     * Mentor rejects call
     */
    socket.on("reject_call", async (data) => {
      try {
        const { callId, userId } = data;

        await CallSession.findByIdAndUpdate(callId, {
          callStatus: "rejected",
        });

        io.to(userId).emit("call_rejected", { callId });
        console.log(`❌ Call rejected: ${callId}`);
      } catch (error) {
        console.error("❌ reject_call error:", error.message);
      }
    });

    /**
     * End call
     */
    socket.on("end_call", async (data) => {
      try {
        const { callId } = data;

        await CallSession.findByIdAndUpdate(callId, {
          callStatus: "ended",
        });

        console.log(`⏹️ Call ended: ${callId}`);
      } catch (error) {
        console.error("❌ end_call error:", error.message);
      }
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    6. DISCONNECT HANDLING
     * ═══════════════════════════════════════════════════════════
     */

    socket.on("disconnect", () => {
      const userId = socket.userId;
      const userRole = socket.userRole;

      if (userId) {
        const userData = onlineUsers.get(userId);

        if (userData && userData.socketId === socketId) {
          onlineUsers.delete(userId);

          // Broadcast mentor offline status
          if (userRole === "mentor") {
            io.emit("mentor_online_status", {
              mentorId: userId,
              status: "offline",
              timestamp: new Date(),
            });
          }

          console.log(`👋 User ${userId} disconnected`);
          console.log(`📊 Active users: ${onlineUsers.size}`);
        }
      }

      // Clean up chat room if exists
      if (socket.chatRoomId) {
        const room = activeChatRooms.get(socket.chatRoomId);
        if (room) {
          activeChatRooms.delete(socket.chatRoomId);
          console.log(`🗑️ Chat room cleaned: ${socket.chatRoomId}`);
        }
      }
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    7. UTILITY EVENTS
     * ═══════════════════════════════════════════════════════════
     */

    /**
     * Get all online mentors
     */
    socket.on("get_online_mentors", () => {
      const onlineMentors = Array.from(onlineUsers.entries())
        .filter(([_, userData]) => userData.role === "mentor")
        .map(([userId, userData]) => ({
          mentorId: userId,
          name: userData.data?.mentorName,
          image: userData.data?.mentorImage,
          connectTime: userData.connectTime,
        }));

      socket.emit("online_mentors_list", onlineMentors);
    });

    /**
     * Get user presence
     */
    socket.on("check_mentor_status", (data) => {
      const { mentorId } = data;
      const isOnline = onlineUsers.has(mentorId);

      socket.emit("mentor_status", {
        mentorId,
        isOnline,
        timestamp: new Date(),
      });
    });

    /**
     * Debug helper: return full onlineUsers map for troubleshooting
     */
    socket.on("debug_online_users", (ack) => {
      const snapshot = Array.from(onlineUsers.entries()).map(([userId, data]) => ({
        userId,
        socketId: data.socketId,
        role: data.role,
        connectedAt: data.connectTime,
      }));

      if (typeof ack === "function") {
        ack({ users: snapshot, count: snapshot.length });
      }
    });

    /**
     * ═══════════════════════════════════════════════════════════
     *    8. WEBRTC SIGNALING HANDLERS
     * ═══════════════════════════════════════════════════════════
     */

    /**
     * WebRTC Offer - User initiates connection
     * Event: 'webrtc-offer'
     * Data: { callId, from, to, offer }
     */
    socket.on("webrtc-offer", (data) => {
      try {
        const { callId, from, to, offer } = data;
        const targetSocketId = resolveSocketId(to);

        console.log(`📡 WebRTC Offer from ${from} to ${to} (resolved to ${targetSocketId})`);
        console.log(`   Active sockets: ${io.sockets.sockets.size} | onlineUsers: ${onlineUsers.size}`);

        if (!targetSocketId) {
          console.warn(`⚠️ Unable to resolve target socket for WebRTC offer: ${to}`);
          return;
        }

        // Forward offer to the receiving peer (with acknowledgement callback)
        io.to(targetSocketId).emit("webrtc-offer", {
          callId,
          from,
          offer,
          timestamp: new Date(),
        });
        console.log(`✅ Emitted webrtc-offer to ${targetSocketId}`);
      } catch (error) {
        console.error("❌ webrtc-offer error:", error.message);
      }
    });

    /**
     * WebRTC Answer - Mentor responds to offer
     * Event: 'webrtc-answer'
     * Data: { callId, from, to, answer }
     */
    socket.on("webrtc-answer", (data) => {
      try {
        const { callId, from, to, answer } = data;
        const targetSocketId = resolveSocketId(to);

        console.log(`📡 WebRTC Answer from ${from} to ${to} (resolved to ${targetSocketId})`);
        console.log(`   Active sockets: ${io.sockets.sockets.size} | onlineUsers: ${onlineUsers.size}`);

        if (!targetSocketId) {
          console.warn(`⚠️ Unable to resolve target socket for WebRTC answer: ${to}`);
          return;
        }

        // Forward answer back to the offering peer (with acknowledgement callback)
        io.to(targetSocketId).emit("webrtc-answer", {
          callId,
          from,
          answer,
          timestamp: new Date(),
        });
        console.log(`✅ Emitted webrtc-answer to ${targetSocketId}`);
      } catch (error) {
        console.error("❌ webrtc-answer error:", error.message);
      }
    });

    /**
     * ICE Candidate - For NAT traversal
     * Event: 'webrtc-ice-candidate'
     * Data: { callId, from, to, candidate }
     */
    socket.on("webrtc-ice-candidate", (data) => {
      try {
        const { callId, from, to, candidate } = data;
        const targetSocketId = resolveSocketId(to);

        console.log(`❄️ ICE Candidate from ${from} to ${to} (resolved to ${targetSocketId})`);
        console.log(`   Active sockets: ${io.sockets.sockets.size} | onlineUsers: ${onlineUsers.size}`);

        if (!targetSocketId) {
          console.warn(`⚠️ Unable to resolve target socket for ICE candidate: ${to}`);
          return;
        }

        io.to(targetSocketId).emit("webrtc-ice-candidate", {
          callId,
          from,
          candidate,
          timestamp: new Date(),
        });
        console.log(`✅ Emitted webrtc-ice-candidate to ${targetSocketId}`);
      } catch (error) {
        console.error("❌ webrtc-ice-candidate error:", error.message);
      }
    });

    /**
     * Call Ready - Indicates peer is on the call page and ready to receive signaling.
     * Event: 'call-ready'
     * Data: { callId, from, to }
     */
    socket.on("call-ready", (data) => {
      try {
        const { callId, from, to } = data;
        const targetSocketId = resolveSocketId(to);

        console.log(`📡 Call ready from ${from} to ${to} (resolved to ${targetSocketId})`);
        console.log(`   Active sockets: ${io.sockets.sockets.size} | onlineUsers: ${onlineUsers.size}`);

        if (!targetSocketId) {
          console.warn(`⚠️ Unable to resolve target socket for call-ready: ${to}`);
          return;
        }

        io.to(targetSocketId).emit("peer-ready", {
          callId,
          from,
          timestamp: new Date(),
        });

        console.log(`✅ Emitted peer-ready to ${targetSocketId}`);
      } catch (error) {
        console.error("❌ call-ready error:", error.message);
      }
    });

    /**
     * Call User - Initiate WebRTC call (user side)
     * Event: 'call-user'
     * Data: { from, to, fromName, callType, callId }
     */
    socket.on("call-user", async (data) => {
      try {
        const { from, to, fromName, callType, callId } = data;
        console.log(`\n📞 INCOMING CALL REQUEST`);
        console.log(`   From: ${from} (${fromName})`);
        console.log(`   To Mentor: ${to}`);
        console.log(`   Type: ${callType}`);
        console.log(`   CallId: ${callId}`);

        // Create call session with the provided callId
        const generatedRoomId = `${from}-${to}-${Date.now()}`;
        const callSession = await CallSession.create({
          userId: from,
          userName: fromName,
          mentorId: to,
          callType: callType || "video",
          roomId: generatedRoomId,
          callId: callId,  // ✅ STORE THE PROVIDED CALLID
          callStatus: "initiated",
        });

        console.log(`   Session created: ${callSession._id}`);
        console.log(`   CallId stored: ${callId}`);

        // Look up mentor's socket ID from onlineUsers map
        const mentorData = onlineUsers.get(to);
        
        console.log(`\n📌 DEBUGGING INFO:`);
        console.log(`   Attempting to find mentor: ${to}`);
        console.log(`   Active online users:`, Array.from(onlineUsers.keys()));
        console.log(`   Mentor found:`, mentorData ? 'YES' : 'NO');
        
        if (!mentorData) {
          console.log(`❌ Mentor ${to} is OFFLINE or NOT registered`);
          socket.emit("call-error", { 
            message: `Mentor is offline. Please try again later.`,
            mentorId: to 
          });
          return;
        }

        console.log(`✅ Mentor found in onlineUsers`);
        console.log(`   Mentor Socket ID: ${mentorData.socketId}`);
        console.log(`   Mentor Role: ${mentorData.role}`);

        // Send call notification to mentor using their socket ID and the provided callId
        io.to(mentorData.socketId).emit(
          "incoming-call",
          {
            callerId: from,
            callerName: fromName,
            callId: callId || callSession._id,
            callType: callType || "video",
            timestamp: new Date(),
          },
          (ack) => {
            console.log(
              `✅ Signaling ACK received from ${mentorData.socketId}:`,
              ack
            );
          }
        );

        console.log(`✅ Call notification SENT to mentor socket: ${mentorData.socketId}`);
        console.log(`   Room broadcast to: ${to}`);
        console.log(`\n`);
      } catch (error) {
        console.error("❌ call-user error:", error);
        const msg = error.message || "Failed to initiate call";
        socket.emit("call-error", { message: msg });
      }
    });

    /**
     * Call Accepted - Mentor accepts the call
     * Event: 'call-accepted'
     * Data: { to, signal, callId }
     */
    socket.on("call-accepted", async (data) => {
      try {
        const { to, signal, callId } = data;
        console.log(`✅ Call accepted: ${callId}`);

        // Update call session status by callId (not _id)
        await CallSession.findOneAndUpdate(
          { callId: callId },  // ✅ QUERY BY CALLID
          { callStatus: "accepted" },
          { new: true }
        );

        // Resolve the target socket id (supports being passed either a userId or a socketId)
        const targetSocketId = resolveSocketId(to);
        if (!targetSocketId) {
          console.warn(`⚠️ Could not resolve target for call-accepted: ${to}`);
          return;
        }

        // Send acceptance signal back to caller
        io.to(targetSocketId).emit("call-accepted", {
          signal,
          callId,
          timestamp: new Date(),
        });

        console.log(`✅ Call acceptance signal sent to caller socket: ${targetSocketId}`);
      } catch (error) {
        console.error("❌ call-accepted error:", error.message);
      }
    });

    /**
     * Call Rejected - Mentor rejects the call
     * Event: 'call-rejected'
     * Data: { to, callId, reason }
     */
    socket.on("call-rejected", async (data) => {
      try {
        const { to, callId, reason } = data;
        console.log(`❌ Call rejected: ${callId}`);

        // Update call session status by callId (not _id)
        await CallSession.findOneAndUpdate(
          { callId: callId },  // ✅ QUERY BY CALLID
          {
            callStatus: "rejected",
            rejectionReason: reason,
          },
          { new: true }
        );

        const targetSocketId = resolveSocketId(to);
        if (!targetSocketId) {
          console.warn(`⚠️ Could not resolve target for call-rejected: ${to}`);
          return;
        }

        // Notify caller
        io.to(targetSocketId).emit("call-rejected", {
          callId,
          reason: reason || "Call rejected",
          timestamp: new Date(),
        });

        console.log(`❌ Rejection notification sent to caller socket: ${targetSocketId}`);
      } catch (error) {
        console.error("❌ call-rejected error:", error.message);
      }
    });

    /**
     * End Call - Terminate active WebRTC call
     * Event: 'end-call'
     * Data: { to, callId }
     */
    socket.on("end-call", async (data) => {
      try {
        const { to, callId } = data;
        console.log(`⏹️ Call ended: ${callId}`);

        // Update call session status by callId (not _id)
        await CallSession.findOneAndUpdate(
          { callId: callId },  // ✅ QUERY BY CALLID
          {
            callStatus: "ended",
            endTime: new Date(),
          },
          { new: true }
        );

        const targetSocketId = resolveSocketId(to);
        if (!targetSocketId) {
          console.warn(`⚠️ Could not resolve target for end-call: ${to}`);
          return;
        }

        // Notify the other peer
        io.to(targetSocketId).emit("call-ended", {
          callId,
          timestamp: new Date(),
        });

        console.log(`⏹️ Call end notification sent to socket: ${targetSocketId}`);
      } catch (error) {
        console.error("❌ end-call error:", error.message);
      }
    });

    // Handle socket errors
    socket.on("error", (error) => {
      console.error(`⚠️ Socket error: ${error.message}`);
    });
  });
};