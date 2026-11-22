import React, { useEffect, useRef } from 'react';
import { Phone, PhoneOff, Mic, MicOff } from 'lucide-react';
import { toast } from 'react-toastify';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import useWebRTC from '../../hooks/useWebRTC';
import styles from './VoiceCall.module.css';

/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║         VOICE CALL COMPONENT (AUDIO-ONLY)                     ║
 * ║   Real-Time Peer-to-Peer Voice Calling with WebRTC            ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

const VoiceCall = ({ callId, localUserId, remoteUserId, remoteUserName, onEndCall, isInitiator = false }) => {
  const remoteAudioRef = useRef(null);

  const {
    remoteStream,
    callStatus,
    error,
    mediaReady,  // ✅ GET MEDIA READY STATUS
    getLocalMedia,
    createAndSendOffer,
    endCall,
    toggleAudio,
    isMuted,
  } = useWebRTC(callId, localUserId, remoteUserId, isInitiator);

  // Initialize local media and establish connection
  useEffect(() => {
    const initCall = async () => {
      try {
        console.log('\n🎤 [VoiceCall.initCall] STARTED');
        console.log(`   isInitiator: ${isInitiator}`);
        // Get local media (audio only)
        console.log(`   Calling getLocalMedia({ audio: true, video: false })...`);
        const stream = await getLocalMedia({ audio: true, video: false });
        
        console.log(`✅ [VoiceCall.initCall] getLocalMedia returned stream`);
        console.log(`   Stream audio tracks: ${stream?.getAudioTracks().length || 0}`);

        // If initiator, create and send offer
        if (isInitiator) {
          console.log(`📤 [VoiceCall.initCall] Scheduling offer creation (isInitiator=true)`);
          setTimeout(() => {
            console.log(`📤 [VoiceCall.initCall] TIMEOUT FIRED - Calling createAndSendOffer now`);
            createAndSendOffer();
          }, 500);
        } else {
          console.log(`⏳ [VoiceCall.initCall] NOT initiator, waiting for offer from peer`);
        }
        console.log('');
      } catch (err) {
        // Microphone completely unavailable
        console.error(`❌ [VoiceCall.initCall] CRITICAL: Could not get audio:`, err);
        console.log('');
      }
    };

    initCall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitiator]);

  // Attach remote stream to audio element
  useEffect(() => {
    if (remoteStream) {
      console.group('🔊 ATTACHING REMOTE VOICE STREAM');
      console.log(`   Audio tracks: ${remoteStream.getAudioTracks().length}`);
      remoteStream.getAudioTracks().forEach((track, idx) => {
        console.log(`   [${idx}] Audio - Enabled: ${track.enabled}, ReadyState: ${track.readyState}`);
      });
      console.groupEnd();

      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current
          .play()
          .then(() => console.log('✅ Remote audio playback started'))
          .catch((err) => console.warn('⚠️ Remote audio autoplay blocked:', err));

        console.log('✅ Remote voice stream attached to AUDIO element');
      }
    }
  }, [remoteStream]);

  const handleEndCall = async () => {
    await endCall();
    onEndCall && onEndCall();
  };

  // ✅ FIXED: Only show error if both error exists AND we have no audio stream
  // If remoteStream or callStatus is connected, we're actively in a call - ignore error
  if (error && !remoteStream && callStatus !== 'connected') {
    return (
      <motion.div
        className={styles.errorContainer}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        <div className={styles.errorMessage}>
          <p>❌ Call Error</p>
          <p>{error}</p>
          <button onClick={handleEndCall} className={styles.endCallBtn}>
            End Call
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      className={styles.container}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
    >
      {/* Hidden audio element for remote voice playback */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        style={{ display: 'none' }}
      />

      {/* Main content container */}
      <motion.div
        className={styles.contentContainer}
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        {/* Avatar or user indicator */}
        <motion.div
          className={styles.avatar}
          animate={{
            scale: callStatus === 'connected' ? [1, 1.1, 1] : 1,
          }}
          transition={{
            duration: 1.5,
            repeat: callStatus === 'connected' ? Infinity : 0,
          }}
        >
          <span>🎤</span>
        </motion.div>

        {/* User information */}
        <motion.div
          className={styles.userInfo}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <h1>{remoteUserName}</h1>
          <p className={styles.callStatus}>
            {callStatus === 'connecting' && '📞 Connecting...'}
            {callStatus === 'connected' && '✅ Connected'}
            {callStatus === 'idle' && '⏳ Initializing...'}
            {callStatus === 'ended' && '⏹️ Call Ended'}
          </p>
        </motion.div>

        {/* Call duration (optional - can be enhanced with actual duration tracking) */}
        <motion.div
          className={styles.duration}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          {callStatus === 'connected' && <span>🟢 Active</span>}
        </motion.div>
      </motion.div>

      {/* Control buttons container */}
      <motion.div
        className={styles.controlBar}
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2, duration: 0.4 }}
      >
        {/* Mute Button */}
        <motion.button
          className={`${styles.controlBtn} ${isMuted ? styles.active : ''}`}
          onClick={toggleAudio}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          title="Toggle microphone"
        >
          {isMuted ? (
            <>
              <MicOff size={24} />
              <span>Unmute</span>
            </>
          ) : (
            <>
              <Mic size={24} />
              <span>Mute</span>
            </>
          )}
        </motion.button>

        {/* End Call Button */}
        <motion.button
          className={`${styles.controlBtn} ${styles.endBtn}`}
          onClick={handleEndCall}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          title="End call"
        >
          <PhoneOff size={24} />
          <span>End Call</span>
        </motion.button>
      </motion.div>
    </motion.div>
  );
};

export default VoiceCall;
