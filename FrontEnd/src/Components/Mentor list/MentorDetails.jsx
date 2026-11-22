import React, { useEffect, useState } from "react";

import { useParams, useNavigate } from "react-router-dom";

import axios from "axios";

import ReviewSection from "./ReviewSection";


import { Video, Phone, MessageCircle, MapPin, Briefcase, GraduationCap } from "lucide-react";
// eslint-disable-next-line no-unused-vars
import { motion } from "framer-motion";
// Use shared socket instance for consistency across all components
import socket from "../../Socket/socket";


import styles from "./MentorDetails.module.css";



const MentorDetails = () => {

  const { id } = useParams();

  const navigate = useNavigate();

  const [mentor, setMentor] = useState(null);

  const [loading, setLoading] = useState(true);



  useEffect(() => {

    const fetchMentor = async () => {

      try {

        const token = localStorage.getItem("token");

        const res = await axios.get(

          `http://localhost:3000/mentors/mentorRegister/specificmentor/${id}`,

          { headers: { Authorization: `Bearer ${token}` } }

        );

        if (res.data.success) setMentor(res.data.mentor);

      } catch (err) {

        console.error("Fetch error:", err);

      } finally {

        setLoading(false);

      }

    };

    fetchMentor();

  }, [id]);

  // handle any server-side call errors (mentor offline etc.)
  useEffect(() => {
    const onCallError = (errData) => {
      console.error('⚠️ Server returned call-error', errData);
      if (errData?.message) {
        alert(`Call Failed: ${errData.message}`);
        console.error(`Call failed: ${errData.message}`);
      }
    };

    socket.on('call-error', onCallError);
    return () => {
      socket.off('call-error', onCallError);
    };
  }, []);



 const initiateCall = (callType) => {
  const userId = localStorage.getItem("userId");
  const userName = localStorage.getItem("userName");

  console.log(`\n📞 INITIATING ${callType.toUpperCase()} CALL`);
  console.log(`   From User: ${userId} (${userName})`);
  console.log(`   To Mentor: ${id} (${mentor?.name})`);

  if (!userId || !userName) {
    console.error("❌ User not logged in");
    alert("Please login first");
    return;
  }

  // ensure socket connection before emitting
  if (!socket.connected) {
    console.log("   Socket not connected, attempting to connect...");
    socket.connect();
  }

  console.log(`   Socket connected: ${socket.connected}`);
  
  if (callType === "chat") {
    navigate("/chat", {
      state: {
        userId,
        mentorId: id,
        userName,
        mentorName: mentor?.name || "Mentor",
        chatData: {
          mentorImage: mentor?.profileThumbnail,
          mentorDomain: mentor?.domain,
        },
      },
    });
    return;
  }

  // Generate a unique callId for WebRTC signaling
  const callId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Emit a WebRTC call request to the mentor
  console.log(`   Generated callId: ${callId}`);
  console.log(`\n📨 Emitting 'call-user' event to backend`);
  
  socket.emit("call-user", {
    from: userId,
    to: id,
    fromName: userName,
    callType,
    callId,  // Include callId in the request
  });

  console.log(`   ✅ 'call-user' emitted successfully`);
  console.log(`   Navigating to call page...\n`);

  // Navigate to call page with the same callId
  navigate("/call", {
    state: {
      callType,
      remoteUserId: id,
      remoteUserName: mentor?.name || "Mentor",
      role: "user",
      callId,
      isInitiator: true,
    },
  });
};


  if (loading) return <div className={styles.wrapper}><h2>Loading Profile...</h2></div>;



  return (

    <div className={styles.wrapper}>

      {/* Baaki ka UI code same rahega... */}

      <motion.div

        initial={{ opacity: 0, scale: 0.95 }}

        animate={{ opacity: 1, scale: 1 }}

        className={styles.glassCard}

      >

        <div className={styles.profileHeader}>

          <div className={styles.avatarWrapper}>

            <img

              src={mentor?.profileThumbnail?.url || mentor?.profileThumbnail || "https://via.placeholder.com/180"}

              alt={mentor?.name}

              className={styles.profileImg}

            />

            {mentor?.isVerified && <div className={styles.badge}>VERIFIED MENTOR</div>}

          </div>



          <div className={styles.introText}>

            <h1>{mentor?.name}</h1>

            <p className={styles.tagline}>{mentor?.domain} Expert</p>

            <div className={styles.location}>

              <MapPin size={18} /> {mentor?.address || "Location not specified"}

            </div>

          </div>

        </div>



        <div className={styles.actionGrid}>

          <button onClick={() => initiateCall("video")} className={`${styles.actionBtn} ${styles.videoBtn}`}>

            <Video size={20} /> Video Call

          </button>

          <button onClick={() => initiateCall("voice")} className={`${styles.actionBtn} ${styles.voiceBtn}`}>

            <Phone size={20} /> Voice Call

          </button>

          <button onClick={() => initiateCall("chat")} className={`${styles.actionBtn} ${styles.chatBtn}`}>
            <MessageCircle size={20} /> Chat
          </button>

        </div>



        <div className={styles.contentGrid}>

          <div className={styles.mainBio}>

            <h3>About Myself</h3>

            <p>{mentor?.aboutYourself || "Professional mentor dedicated to helping students grow."}</p>

          </div>

          <div className={styles.sideInfo}>

            <div style={{marginBottom: '30px'}}>

               <h3 style={{display: 'flex', alignItems: 'center', gap: '8px'}}>

                 <Briefcase size={20}/> Experience

               </h3>

               <p style={{color: '#4a5568', fontWeight: '600'}}>{mentor?.yearOfExperience} Years</p>

            </div>

            <h3>Core Skills</h3>

            <div className={styles.skillCloud}>

              {mentor?.skills?.map((skill, index) => {

                const cleanSkill = String(skill).replace(/\[\]"'/g, "");

                return <span key={index} className={styles.skillPill}>{cleanSkill}</span>

              })}

            </div>

          </div>

        </div>



        <div style={{marginTop: '50px', borderTop: '1px solid #edf2f7', paddingTop: '30px'}}>

          <ReviewSection mentorId={id} existingReviews={mentor?.review || []} />

        </div>

      </motion.div>

    </div>

  );

};



export default MentorDetails;