import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from 'lucide-react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import useWebRTC from '../../hooks/useWebRTC';
import socket from '../../Socket/socket';
import styles from './VideoCall.module.css';

/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║         VIDEO CALL COMPONENT                                   ║
 * ║   Real-Time Peer-to-Peer Video Calling with WebRTC            ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

const VideoCall = ({ callId, localUserId, remoteUserId, remoteUserName, onEndCall, isInitiator = false }) => {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const {
    localStream,
    remoteStream,
    callStatus,
    error,
    peerReady,  // ✅ Remote peer is ready for signaling
    getLocalMedia,
    createAndSendOffer,
    endCall,
    toggleAudio,
    toggleVideo,
    isMuted,
    isVideoEnabled,
  } = useWebRTC(callId, localUserId, remoteUserId, isInitiator);

  // Initialize local media and establish connection
  useEffect(() => {
    const initCall = async () => {
      try {
        console.log('\n🎬 [VideoCall.initCall] STARTED');
        console.log(`   isInitiator: ${isInitiator}`);
        // Get local media (try video, fallback to audio-only)
        console.log(`   Calling getLocalMedia({ audio: true, video: true })...`);
        const stream = await getLocalMedia({ audio: true, video: true });
        
        console.log(`✅ [VideoCall.initCall] getLocalMedia returned stream`);
        console.log(`   Stream audio tracks: ${stream?.getAudioTracks().length || 0}`);
        console.log(`   Stream video tracks: ${stream?.getVideoTracks().length || 0}`);

        if (stream && stream.getVideoTracks().length === 0) {
          // video wasn't available, but audio-only succeeded
          console.log(`📷 [VideoCall.initCall] Camera unavailable, using audio-only`);
        } else if (stream) {
          console.log(`📹 [VideoCall.initCall] Full video+audio obtained successfully`);
        }

        console.log('   ✅ Local media ready - waiting for call acceptance to create offer');
        console.log('');
      } catch (err) {
        // Audio-only fallback is handled in the hook
        // If we reach here, both video and audio-only failed
        console.error(`\n❌ [VideoCall.initCall] CRITICAL: Both video and audio-only failed`);
        console.error(`   Error:`, err);
        console.log('');
      }
    };

    initCall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitiator]);

  // Only send the offer once the mentor has accepted, the peer is ready, and the local stream is ready.
  const [offerSent, setOfferSent] = useState(false);
  const [readySent, setReadySent] = useState(false);

  // Reset offer tracking when the stream is cleared (call ended)
  useEffect(() => {
    if (!localStream) {
      setOfferSent(false);
      setReadySent(false);
    }
  }, [localStream]);

  useEffect(() => {
    if (!isInitiator || offerSent) return;
    if (!localStream) {
      console.log('⏳ Waiting for local stream before creating offer...');
      return;
    }

    if (callStatus !== 'accepted') {
      console.log(`⏳ Waiting for call acceptance (callStatus=${callStatus}) before creating offer`);
      return;
    }

    if (!peerReady) {
      console.log('⏳ Waiting for peer to be ready before creating offer');
      return;
    }

    console.log('📤 Peer ready and accepted - creating offer now');
    createAndSendOffer();
    setOfferSent(true);
  }, [callStatus, isInitiator, localStream, peerReady, offerSent, createAndSendOffer]);

  // Attach local stream to video element and emit peer-ready when media is available
  useEffect(() => {
    if (!localStream) return;

    console.log('🎬 Local stream ready in VideoCall');
    console.log(`   Audio tracks: ${localStream.getAudioTracks().length}`);
    console.log(`   Video tracks: ${localStream.getVideoTracks().length}`);

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }

    if (!readySent) {
      console.log('📡 Emitting call-ready to server (local media ready)');
      socket.emit('call-ready', {
        callId,
        from: localUserId,
        to: remoteUserId,
      });
      setReadySent(true);
    }
  }, [localStream, callId, localUserId, remoteUserId, readySent]);

  // Attach remote stream to video AND audio elements
  useEffect(() => {
    if (remoteStream) {
      console.group('📹 ATTACHING REMOTE STREAM');
      console.log(`   Audio tracks: ${remoteStream.getAudioTracks().length}`);
      remoteStream.getAudioTracks().forEach((track, idx) => {
        console.log(`   [${idx}] Audio - Enabled: ${track.enabled}, ReadyState: ${track.readyState}`);
      });
      console.log(`   Video tracks: ${remoteStream.getVideoTracks().length}`);
      remoteStream.getVideoTracks().forEach((track, idx) => {
        console.log(`   [${idx}] Video - Enabled: ${track.enabled}, ReadyState: ${track.readyState}`);
      });
      console.groupEnd();

      // Attach to video element (which should play both video and audio)
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current
          .play()
          .then(() => console.log('✅ Remote video playback started'))
          .catch((err) => console.warn('⚠️ Remote video autoplay blocked:', err));

        console.log('✅ Remote stream attached to VIDEO element');
      }

      // ALSO attach to audio element for explicit audio control and fallback
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current
          .play()
          .then(() => console.log('✅ Remote audio playback started'))
          .catch((err) => console.warn('⚠️ Remote audio autoplay blocked:', err));

        console.log('✅ Remote stream attached to AUDIO element');
      }
    }
  }, [remoteStream]);

  const handleEndCall = async () => {
    await endCall();
    onEndCall && onEndCall();
  };

  // ✅ FIXED: Only show error if BOTH conditions are true:
  // 1. error state exists (camera failed)
  // 2. AND localStream is null (audio-only fallback also failed)
  // If localStream exists, it means audio-only fallback worked - NOT an error!
  if (error && localStream === null) {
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
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
    >
      {/* Remote Video (Full Screen) */}
      <div className={styles.remoteVideoContainer}>
        {remoteStream ? (
          <>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={styles.remoteVideo}
            />
            {/* Hidden audio element as backup for audio playback */}
            <audio
              ref={remoteAudioRef}
              autoPlay
              playsInline
              style={{ display: 'none' }}
            />
            <motion.div
              className={styles.remoteUserName}
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {remoteUserName}
            </motion.div>
          </>
        ) : (
          <div className={styles.noRemoteVideo}>
            <div className={styles.spinner} />
            <p>Connecting to {remoteUserName}...</p>
          </div>
        )}
      </div>

      {/* Local Video (PiP - Picture in Picture) */}
      <motion.div
        className={styles.localVideoContainer}
        whileHover={{ scale: 1.05 }}
      >
        {localStream ? (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={styles.localVideo}
          />
        ) : (
          <div className={styles.noLocalVideo}>
            <p>🎥 Loading camera...</p>
          </div>
        )}
      </motion.div>

      {/* Call Status Indicator */}
      <motion.div
        className={styles.statusBadge}
        animate={{
          opacity: [0.6, 1, 0.6],
        }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        {callStatus === 'connecting' && '📞 Connecting...'}
        {callStatus === 'connected' && '✅ Connected'}
        {callStatus === 'idle' && '⏳ Initializing...'}
        {callStatus === 'ended' && '⏹️ Call Ended'}
      </motion.div>

      {/* Control Bar */}
      <motion.div
        className={styles.controlBar}
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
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
              <MicOff size={20} />
              <span>Mic Off</span>
            </>
          ) : (
            <>
              <Mic size={20} />
              <span>Mic On</span>
            </>
          )}
        </motion.button>

        {/* Video Toggle Button */}
        <motion.button
          className={`${styles.controlBtn} ${!isVideoEnabled ? styles.active : ''}`}
          onClick={toggleVideo}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.95 }}
          title="Toggle video"
        >
          {isVideoEnabled ? (
            <>
              <Video size={20} />
              <span>Video On</span>
            </>
          ) : (
            <>
              <VideoOff size={20} />
              <span>Video Off</span>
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
          <PhoneOff size={20} />
          <span>End Call</span>
        </motion.button>
      </motion.div>
    </motion.div>
  );
};

export default VideoCall;
