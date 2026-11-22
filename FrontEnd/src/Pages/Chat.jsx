import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import socket from "../Socket/socket";
import styles from "./Chat.module.css";

/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║              REAL-TIME CHAT COMPONENT                         ║
 * ║   Production-Grade User ↔ Mentor Messaging System             ║
 * ║   Features: Socket.IO, Typing Indicators, Auto-Scroll          ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

const Chat = (props = {}) => {
  const location = useLocation();
  const navigate = useNavigate();

  // ═══ State Management ═══
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [chatActive, setChatActive] = useState(false);
  const [mentorOnline, setMentorOnline] = useState(false);

  // ═══ Refs ═══
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // ═══ Get Data from Location State or props ═══
  const {
    userId: propUserId,
    mentorId: propMentorId,
    userName: propUserName,
    mentorName: propMentorName,
    chatData: propChatData = {},
    callData: propCallData = {},
    role: propRole,
  } = props;

  const {
    userId: stateUserId,
    mentorId: stateMentorId,
    userName: stateUserName = "User",
    mentorName: stateMentorName = "Mentor",
    chatData: stateChatData = {},
    callData: stateCallData = {},
    role: stateRole,
  } = location.state || {};

  // Use callData for backward compatibility
  const finalUserId =
    propUserId || stateUserId || stateCallData?.userId || propCallData?.userId;
  const finalMentorId =
    propMentorId || stateMentorId || stateCallData?.mentorId || propCallData?.mentorId;
  const finalUserName =
    propUserName || stateUserName || stateCallData?.userName || propCallData?.userName || "User";
  const finalMentorName =
    propMentorName || stateMentorName || stateCallData?.mentorName || propCallData?.mentorName || "Mentor";
  const mentorImage = propChatData?.mentorImage || stateChatData?.mentorImage;

  // determine role: prefer prop > state > default to user
  const role = propRole || stateRole || "user";
  const isMentor = role === "mentor";

  // computed ids according to role
  const senderId = isMentor ? finalMentorId : finalUserId;
  const receiverId = isMentor ? finalUserId : finalMentorId;
  const senderName = isMentor ? finalMentorName : finalUserName;
  const senderRole = isMentor ? "mentor" : "user";

  /**
   * ═══════════════════════════════════════════════════════════
   *    UTILITY: Auto-scroll to latest message
   * ═══════════════════════════════════════════════════════════
   */
  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  /**
   * ═══════════════════════════════════════════════════════════
   *    SOCKET CONNECTION & INITIALIZATION
   * ═══════════════════════════════════════════════════════════
   */


  useEffect(() => {
    // Validate required data
    if (!finalUserId || !finalMentorId) {
      console.error("Missing data:", { userId: finalUserId, mentorId: finalMentorId });
      toast.error("Invalid chat parameters");
      setTimeout(() => navigate("/"), 2000);
      return;
    }

    // Connect socket if not already connected
    if (!socket.connected) {
      console.log("Connecting socket...");
      socket.connect();
    }

    // Emit join event according to role so server can track us correctly
    const myId = isMentor ? finalMentorId : finalUserId;
    const myRole = isMentor ? "mentor" : "user";

    if (isMentor) {
      socket.emit("mentor_join", {
        userId: myId,
        role: myRole,
        mentorName: finalMentorName,
      });
      console.log("[Chat] emitted mentor_join", myId);
    } else {
      socket.emit("user_join", {
        userId: myId,
        role: myRole,
        mentorName: finalMentorName,
        mentorImage,
      });
      console.log("[Chat] emitted user_join", myId);
    }

    // Load previous message history
    socket.emit("load_message_history", {
      senderId: finalUserId,
      receiverId: finalMentorId,
    });

    socket.on("message_history", (data) => {
      setMessages(data.messages || []);
      scrollToBottom();
      setIsLoading(false);
    });

    return () => {
      socket.off("message_history");
      // No longer disconnecting shared socket here. Other parts of app (mentor dashboard)
      // rely on the persistent connection. We leave socket connected and only
      // cleanup event listeners elsewhere.
    };
  }, [finalUserId, finalMentorId, finalUserName, finalMentorName, isMentor, mentorImage, navigate]);


  /**
   * ═══════════════════════════════════════════════════════════
   *    JOIN CHAT ROOM
   * ═══════════════════════════════════════════════════════════
   */

  const hasJoinedRef = useRef(false);

  useEffect(() => {
    const joinChat = () => {
      console.log("▶️ Emitting join_chat", { userId: finalUserId, mentorId: finalMentorId });
      socket.emit("join_chat", {
        userId: finalUserId,
        mentorId: finalMentorId,
        userName: finalUserName,
        mentorName: finalMentorName,
        role: role,
      });
    };

    // Join chat when component mounts
    joinChat();

    // Listen for room joined confirmation
    socket.on("chat_room_joined", (data) => {
      console.log("✅ Chat room joined:", data.chatRoomId);
      setChatActive(true);
      if (!hasJoinedRef.current) {
        toast.success("Connected to chat!");
        hasJoinedRef.current = true;
      }
    });

    // Mentor offline notification
    socket.on("mentor_offline", (data) => {
      console.log("⚠️ Received mentor_offline", data);
      setMentorOnline(false);
      toast.info("Mentor is currently offline");
      setChatActive(false);
    });

    return () => {
      socket.off("chat_room_joined");
      socket.off("mentor_offline");
    };
  }, [finalUserId, finalMentorId, finalUserName, finalMentorName, role]);

  /**
   * ═══════════════════════════════════════════════════════════
   *    RECEIVE MESSAGES IN REAL-TIME
   * ═══════════════════════════════════════════════════════════
   */

  useEffect(() => {
    socket.on("receive_message", (messageData) => {
      console.log("[Chat] receive_message event", messageData);
      setMessages((prev) => [...prev, messageData]);
      scrollToBottom();

      // Notification
      if (messageData.senderRole === "mentor") {
        // toast.info(`${finalMentorName}: ${messageData.message}`);
      }
    });

    return () => {
      socket.off("receive_message");
    };
  }, []);

  /**
   * ═══════════════════════════════════════════════════════════
   *    SEND MESSAGE
   * ═══════════════════════════════════════════════════════════
   */

  const handleSendMessage = (e) => {
    e.preventDefault();

    if (!messageText.trim()) {
      toast.warning("Message cannot be empty");
      return;
    }

    if (!chatActive && !socket.connected) {
      toast.error("Chat not connected. Reconnecting...");
      return;
    }

    // Create message object
    const messageData = {
      chatRoomId: [finalUserId, finalMentorId].sort().join("-"),
      senderId,
      receiverId,
      senderRole,
      message: messageText,
      senderName,
      timestamp: new Date(),
    };

    // Send via socket
    console.log("[Chat] emitting send_message", messageData);
    socket.emit("send_message", messageData);

    // (no local push - server will broadcast back, avoids duplicates)
    setMessageText("");
    inputRef.current?.focus();

    // Stop typing indicator
    socket.emit("user_typing", {
      chatRoomId: messageData.chatRoomId,
      userId: finalUserId,
      userName: finalUserName,
      isTyping: false,
    });

    scrollToBottom();
  };

  /**
   * ═══════════════════════════════════════════════════════════
   *    TYPING INDICATOR
   * ═══════════════════════════════════════════════════════════
   */

  const handleTyping = (e) => {
    setMessageText(e.target.value);

    if (!isTyping) {
      setIsTyping(true);

      const chatRoomId = [finalUserId, finalMentorId].sort().join("-");
      socket.emit("user_typing", {
        chatRoomId,
        userId: finalUserId,
        userName: finalUserName,
        isTyping: true,
      });
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Set new timeout
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);

      const chatRoomId = [finalUserId, finalMentorId].sort().join("-");
      socket.emit("user_typing", {
        chatRoomId,
        userId: finalUserId,
        userName: finalUserName,
        isTyping: false,
      });
    }, 2000);
  };

  /**
   * ═══════════════════════════════════════════════════════════
   *    LISTEN FOR TYPING STATUS
   * ═══════════════════════════════════════════════════════════
   */

  useEffect(() => {
    socket.on("typing_status", (data) => {
      setTypingUsers(data.typingUsers.filter((u) => u.id !== finalUserId));
    });

    return () => {
      socket.off("typing_status");
    };
  }, [finalUserId]);

  /**
   * ═══════════════════════════════════════════════════════════
   *    MENTOR ONLINE STATUS
   * ═══════════════════════════════════════════════════════════
   */

  useEffect(() => {
    socket.on("mentor_online_status", (data) => {
      if (data.mentorId === finalMentorId) {
        setMentorOnline(data.status === "online");
      }
    });

    // Check mentor status on load
    socket.emit("check_mentor_status", { mentorId: finalMentorId });

    socket.on("mentor_status", (data) => {
      if (data.mentorId === finalMentorId) {
        setMentorOnline(data.isOnline);
      }
    });

    return () => {
      socket.off("mentor_online_status");
      socket.off("mentor_status");
    };
  }, [finalMentorId]);

  /**
   * ═══════════════════════════════════════════════════════════
   *    RENDER: Loading State
   * ═══════════════════════════════════════════════════════════
   */

  if (isLoading) {
    return (
      <div className={styles.chatContainer}>
        <div className={styles.loadingState}>
          <div className={styles.spinner}></div>
          <p>Loading chat...</p>
        </div>
      </div>
    );
  }

  /**
   * ═══════════════════════════════════════════════════════════
   *    RENDER: Main Chat UI
   * ═══════════════════════════════════════════════════════════
   */

  return (
    <div className={styles.chatContainer}>
      {/* Header */}
      <div className={styles.chatHeader}>
        <div className={styles.headerLeft}>
          <button
            className={styles.backButton}
            onClick={() => {
              if (props.onClose) {
                props.onClose();
              } else {
                navigate("/");
              }
            }}
            title="Go back"
          >
            ← Back
          </button>
          <div className={styles.mentorInfo}>
            <h2 className={styles.headerTitle}>{finalMentorName}</h2>
            <span
              className={`${styles.onlineIndicator} ${
                mentorOnline ? styles.online : styles.offline
              }`}
            >
              {mentorOnline ? "🟢 Online" : "🔴 Offline"}
            </span>
          </div>
        </div>
      </div>

      {/* Messages Container */}
      <div className={styles.messagesContainer}>
        {messages.length === 0 ? (
          <div className={styles.emptyState}>
            <p>No messages yet. Start a conversation!</p>
          </div>
        ) : (
          <>
            {messages.map((msg, index) => {
              const isUserMessage = msg.senderRole === "user";

              return (
                <div
                  key={msg._id || index}
                  className={`${styles.messageWrapper} ${
                    isUserMessage ? styles.userMessage : styles.mentorMessage
                  }`}
                >
                  <div className={styles.messageBubble}>
                    <p className={styles.messageText}>{msg.message}</p>
                    <span className={styles.messageTime}>
                      {msg.timestamp
                        ? new Date(msg.timestamp).toLocaleTimeString("en-US", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Typing Indicator */}
            {typingUsers.length > 0 && (
              <div className={`${styles.messageWrapper} ${styles.mentorMessage}`}>
                <div className={styles.messageBubble}>
                  <div className={styles.typingIndicator}>
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}

            {/* Scroll Anchor */}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Area */}
      <form className={styles.inputArea} onSubmit={handleSendMessage}>
        <input
          ref={inputRef}
          type="text"
          value={messageText}
          onChange={handleTyping}
          placeholder="Type your message..."
          className={styles.messageInput}
          disabled={!chatActive}
        />
        <button
          type="submit"
          className={styles.sendButton}
          disabled={!chatActive || !messageText.trim()}
          title="Send message"
        >
          ➤ Send
        </button>
      </form>

      {/* Status Note */}
      {!chatActive && (
        <div className={styles.statusNote}>
          ⚠️ Chat is not active. Mentor may be offline.
        </div>
      )}
    </div>
  );
};

export default Chat;