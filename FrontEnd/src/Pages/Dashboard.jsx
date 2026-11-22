import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import styles from './Dashboard.module.css'; 
import { Video, Phone, Users, DollarSign, MessageSquare, Bell } from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';
// Use shared socket configuration for consistency
import socket from "../Socket/socket"; // reused configured socket instance
import Chat from "./Chat"; // embed chat in dashboard
import IncomingCallPopup from '../Components/IncomingCallPopup/IncomingCallPopup';

// NOTE: The shared socket will be connected manually when needed and automatically
// handles reconnection, transports, etc. We can emit events from any component.

// ensure socket is connected when dashboard mounts
if (!socket.connected) {
  socket.connect();
}

const MentorDashboard = () => {
  const navigate = useNavigate();
  const [incomingCall, setIncomingCall] = useState(null);
  const [chatActive, setChatActive] = useState(false);
  const [chatParams, setChatParams] = useState({});

  useEffect(() => {
    // LocalStorage se mentorId uthao (Ensure karo login ke waqt ye save ho rahi ho)
    const mentorId = localStorage.getItem("mentorId"); 
    const mentorName = localStorage.getItem("mentorName");
    
    console.log("👀 Dashboard mounting, retrieved mentorId: ", mentorId, " socket.connected=", socket.connected);

    if (mentorId) {
      // Ensure socket is connected before emitting
      const connectAndRegister = () => {
        // 1. Emit presence as mentor so users see us online
        console.log("🔔 Emitting mentor_join with mentorId:", mentorId);
        socket.emit("mentor_join", {
          userId: mentorId,
          role: "mentor",
          mentorName: mentorName || "Mentor",
        });
        console.log("✅ mentor_join emitted successfully");
      };

      // If socket is already connected, emit immediately
      if (socket.connected) {
        connectAndRegister();
      } else {
        // Otherwise wait for connection
        const onConnect = () => {
          console.log("🔌 Socket connected, now registering mentor");
          connectAndRegister();
          socket.off('connect', onConnect);
        };
        socket.on('connect', onConnect);
      }

      // 2. Real-time Incoming Call Listener (WebRTC)
      socket.on("incoming-call", (data, ack) => {
        console.log("🔔 Socket signal received (incoming-call):", data);
        setIncomingCall(data);
        toast.info(`Incoming ${data.callType} call from ${data.callerName}!`, {
          position: "top-right",
          autoClose: false, // persist until action
        });

        // Send acknowledgement back to server to confirm delivery
        if (typeof ack === 'function') {
          ack({ received: true, timestamp: Date.now() });
        }
      });

      // 3. Chat request listener (user clicked chat)
      socket.on("chat_request", (data) => {
        console.log("🔔 chat_request received", data);
        setChatActive(true);
        setChatParams({
          userId: data.userId,
          userName: data.userName,
          mentorId,
          mentorName: mentorName || "Mentor",
          role: "mentor",
        });
      });
    } else {
      console.error("❌ No mentorId found in localStorage");
    }

    return () => {
      socket.off("incoming-call");
      socket.off("chat_request");
    };
  }, []);

  const handleAccept = () => {
    // send acceptance notification to caller
    socket.emit("call-accepted", {
      to: incomingCall.callerId,
      callId: incomingCall.callId,
    });

    // navigate mentor to call page with callId passed
    navigate("/call", {
      state: {
        callType: incomingCall.callType,
        remoteUserId: incomingCall.callerId,
        remoteUserName: incomingCall.callerName,
        role: "mentor",
        callId: incomingCall.callId,  // Pass the existing callId from backend
      },
    });

    setIncomingCall(null);
    toast.dismiss();
  };

  const handleDecline = () => {
    // notify caller about rejection so they can stop waiting
    if (incomingCall?.callerId && incomingCall?.callId) {
      socket.emit("call-rejected", {
        to: incomingCall.callerId,
        callId: incomingCall.callId,
        reason: "Mentor declined the call",
      });
    }
    setIncomingCall(null);
    toast.dismiss();
  };

  return (
    <div className={styles.container}>
      <ToastContainer />

      {/* --- Real-time Incoming Call Popup --- */}
      <AnimatePresence>
        {incomingCall && (
          <IncomingCallPopup
            callerName={incomingCall.callerName}
            callType={incomingCall.callType}
            onAccept={handleAccept}
            onReject={handleDecline}
          />
        )}
      </AnimatePresence>

      <header className={styles.header}>
        <div>
          <h1>Welcome back, Mentor! 👋</h1>
          <p>Real-time calls are now active.</p>
        </div>
        <div className={styles.notificationBell}>
          <Bell />
          <span className={styles.bellDot}></span>
        </div>
      </header>

      <div className={styles.statsGrid}>
        <StatCard icon={<Users />} label="Total Students" value="24" type="blue" />
        <StatCard icon={<MessageSquare />} label="Active Chats" value="12" type="purple" />
        <StatCard icon={<DollarSign />} label="Earnings" value="$1,250" type="green" />
      </div>

      <div className={styles.mainGrid}>
        {/* Baaki ka aapka UI yahan as it is rahega */}
      </div>

      {/* Embedded Chat panel for mentor */}
      {chatActive && (
        <div className={styles.embeddedChatContainer}>
          <Chat
            userId={chatParams.userId}
            mentorId={chatParams.mentorId}
            userName={chatParams.userName}
            mentorName={chatParams.mentorName}
            role={chatParams.role}
            onClose={() => setChatActive(false)}
          />
        </div>
      )}
    </div>
  );
};

const StatCard = ({ icon, label, value, type }) => (
  <div className={styles.card}>
    <div className={`${styles.iconBox} ${styles[type]}`}>{icon}</div>
    <div>
      <p>{label}</p>
      <h2>{value}</h2>
    </div>
  </div>
);

export default MentorDashboard;