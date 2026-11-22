import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import socket from '../Socket/socket';

/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║         WEBRTC HOOK FOR PEER-TO-PEER CONNECTIONS              ║
 * ║   Manages RTCPeerConnection, Media Streams, And Signaling      ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

const useWebRTC = (callId, localUserId, remoteUserId, isInitiator = false) => {
  // State management
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [callStatus, setCallStatus] = useState('idle'); // idle, connecting, connected, ended
  const [error, setError] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [mediaReady, setMediaReady] = useState(false); // ✅ TRACK MEDIA READINESS
  const [peerReady, setPeerReady] = useState(false); // ✅ Track when remote is ready for signaling

  // Refs
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const offerRef = useRef(null);
  const answerRef = useRef(null);
  const pendingOfferRef = useRef(null); // ✅ BUFFER PENDING OFFERS
  const hasSentOfferRef = useRef(false); // ✅ Avoid duplicate offers

  // ICE Server configuration (using public STUN servers)
  // NOTE: For production use, replace or augment with TURN servers to support
  // NATs and symmetric firewalls.
  const iceServers = useMemo(() => [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ], []);

  /**
   * Initialize RTCPeerConnection
   */
  const addLocalTracksToConnection = (pc = peerConnectionRef.current) => {
    if (!pc) {
      console.warn('⚠️ Cannot add local tracks: PeerConnection does not exist yet');
      return;
    }

    const stream = localStreamRef.current;
    if (!stream) {
      console.warn('⚠️ Cannot add local tracks: local stream is not ready');
      return;
    }

    // Avoid re-adding already added tracks (duplicate tracks can break SDP)
    const existingTrackIds = new Set(pc.getSenders().map((s) => s.track?.id).filter(Boolean));

    console.group('🎤 ADDING LOCAL TRACKS TO PEER CONNECTION');
    stream.getTracks().forEach((track, idx) => {
      if (existingTrackIds.has(track.id)) {
        console.log(`   [${idx}] Skipping already-added track (${track.kind})`, track.id);
        return;
      }
      console.log(`   [${idx}] Adding track (${track.kind}) - Enabled: ${track.enabled}, ReadyState: ${track.readyState}`);
      pc.addTrack(track, stream);
    });
    console.groupEnd();
  };

  const initializeConnection = useCallback(() => {
    try {
      const peerConnection = new RTCPeerConnection({ iceServers });
      peerConnectionRef.current = peerConnection;

      // Register handlers before we do any signaling (to avoid missing events)
      // Add local stream tracks (if available) to peer connection
      addLocalTracksToConnection(peerConnection);

      // Handle remote stream
      peerConnection.ontrack = (event) => {
        console.group('📥 REMOTE TRACK RECEIVED');
        console.log(`   Track type: ${event.track.kind}`);
        console.log(`   Track enabled: ${event.track.enabled}`);
        console.log(`   Track readyState: ${event.track.readyState}`);
        console.log(`   Streams count: ${event.streams.length}`);
        console.log(`   Stream ID: ${event.streams[0]?.id}`);
        console.log(`   Receiver: ${event.receiver?.track?.kind}`);
        console.groupEnd();

        const incomingStream = event.streams && event.streams[0]
          ? event.streams[0]
          : new MediaStream([event.track]);

        setRemoteStream(incomingStream);
        remoteStreamRef.current = incomingStream;
      };

      // Handle ICE candidates
      peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          console.log('❄️ Sending ICE candidate');

          const emitCandidate = () => {
            socket.emit('webrtc-ice-candidate', {
              callId,
              from: localUserId,
              to: remoteUserId,
              candidate: event.candidate,
            });
          };

          if (!socket.connected) {
            console.log('📡 Socket not connected yet, waiting for connect before sending ICE');
            const onConnect = () => {
              emitCandidate();
              socket.off('connect', onConnect);
            };
            socket.on('connect', onConnect);
            socket.connect();
          } else {
            emitCandidate();
          }
        }
      };

      // Handle connection state changes
      peerConnection.onconnectionstatechange = () => {
        console.log('🔗 Connection state changed:', peerConnection.connectionState);
        console.log('   ICE connection state:', peerConnection.iceConnectionState);
        console.log('   ICE gathering state:', peerConnection.iceGatheringState);
        
        if (peerConnection.connectionState === 'connected') {
          console.log('✅ WEBRTC CONNECTION ESTABLISHED!');
          setCallStatus('connected');
        } else if (peerConnection.connectionState === 'failed') {
          console.log('❌ WebRTC connection FAILED');
          setCallStatus('ended');
        } else if (peerConnection.connectionState === 'disconnected') {
          console.log('⚠️ WebRTC connection DISCONNECTED');
          setCallStatus('ended');
        }
      };

      // Monitor ICE connection state too
      peerConnection.oniceconnectionstatechange = () => {
        console.log('❄️ ICE connection state:', peerConnection.iceConnectionState);
      };

      // Monitor signaling state
      peerConnection.onsignalingstatechange = () => {
        console.log('📡 Signaling state changed:', peerConnection.signalingState);
      };

      peerConnectionRef.current = peerConnection;
      return peerConnection;
    } catch (err) {
      console.error('❌ Failed to initialize connection:', err);
      setError(err.message);
      throw err;
    }
  }, [callId, localUserId, remoteUserId, iceServers]);

  /**
   * Get local media (audio/video)
   */
  const getLocalMedia = async (constraints = { audio: true, video: true }) => {
    try {
      console.log(`\n🎤 [getLocalMedia] Starting with constraints:`, constraints);
      setCallStatus('connecting');
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      localStreamRef.current = stream;
      setLocalStream(stream);
      setError(null);
      setMediaReady(true);  // ✅ Mark as ready
      
      console.log(`✅ [getLocalMedia] SUCCESS with constraints:`, constraints);
      console.log(`   Audio tracks: ${stream.getAudioTracks().length}`);
      console.log(`   Video tracks: ${stream.getVideoTracks().length}`);
      console.log(`   mediaReady state set to: TRUE\n`);
      return stream;
    } catch (err) {
      console.error(`\n❌ [getLocalMedia] FAILED with constraints:`, constraints);
      console.error(`   Error name: ${err.name}`);
      console.error(`   Error message: ${err.message}\n`);
      setError(err.message);

      // if video was requested but not available, try audio-only once
      if (constraints.video && (err.name === 'NotReadableError' || err.name === 'NotAllowedError' || err.name === 'OverconstrainedError')) {
        console.warn(`📷 [getLocalMedia] Video failed, attempting audio-only fallback...\n`);
        try {
          const audioOnlyStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          
          localStreamRef.current = audioOnlyStream;
          setLocalStream(audioOnlyStream);
          setError(null);
          setMediaReady(true);  // ✅ Mark as ready on fallback success

          // initialize peer connection now that we have audio tracks
          if (!peerConnectionRef.current) {
            console.log(`🔧 [getLocalMedia] Initializing peer connection for audio-only stream`);
            initializeConnection();
          }

          console.log(`✅ [getLocalMedia] AUDIO-ONLY FALLBACK SUCCEEDED`);
          console.log(`   Audio tracks: ${audioOnlyStream.getAudioTracks().length}`);
          console.log(`   mediaReady state set to: TRUE\n`);
          return audioOnlyStream;
        } catch (innerErr) {
          console.error(`\n❌ [getLocalMedia] AUDIO-ONLY FALLBACK ALSO FAILED`);
          console.error(`   Error: ${innerErr.message}\n`);
          setMediaReady(false);
          throw innerErr;
        }
      }

      console.log(`❌ [getLocalMedia] Not retrying - either video not requested or error is different type\n`);
      setMediaReady(false);
      throw err;
    }
  };

  /**
   * Create and send WebRTC offer
   */
  const createAndSendOffer = async () => {
    try {
      if (hasSentOfferRef.current) {
        console.log('ℹ️ Offer already sent for this call, skipping duplicate offer');
        return;
      }

      console.log(`\n📤 [createAndSendOffer] INITIATING`);
      console.log(`   isInitiator: ${isInitiator}`);
      console.log(`   mediaReady: ${mediaReady}`);
      console.log(`   localStream exists: ${localStreamRef.current ? 'YES' : 'NO'}`);
      console.log(`   PC exists: ${peerConnectionRef.current ? 'YES' : 'NO'}`);

      // make sure connection exists
      const pc = peerConnectionRef.current || initializeConnection();

      // Ensure local tracks are attached before creating offer
      addLocalTracksToConnection();

      // guard against attempting a new offer while negotiation is in progress
      if (pc.signalingState && pc.signalingState !== 'stable') {
        console.warn(`⚠️ [createAndSendOffer] Signaling state not stable: ${pc.signalingState}, aborting`);
        return;
      }

      console.log(`   Creating offer... Signaling state: ${pc.signalingState}`);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      offerRef.current = offer;

      console.log(`✅ [createAndSendOffer] Offer created and local description set`);
      console.log(`   Sending to: ${remoteUserId}`);
      console.log(`   CallId: ${callId}`);

      const emitOffer = () => {
        socket.emit('webrtc-offer', {
          callId,
          from: localUserId,
          to: remoteUserId,
          offer,
        });

        hasSentOfferRef.current = true;
        console.log(`✅ [createAndSendOffer] Offer emitted via socket\n`);
      };

      if (!socket.connected) {
        console.log('📡 Socket not connected yet, waiting for connect before emitting offer');
        const onConnect = () => {
          console.log('📡 Socket connected, now emitting offer');
          emitOffer();
          socket.off('connect', onConnect);
        };
        socket.on('connect', onConnect);
        socket.connect();
      } else {
        emitOffer();
      }
    } catch (err) {
      console.error(`❌ [createAndSendOffer] FAILED:`, err);
      setError(err.message);

      // If the failure was due to m-line order mismatch we restart the connection
      if (err.name === 'InvalidAccessError' && /m-lines/.test(err.message)) {
        console.log(`🔄 m-lines mismatch detected, restarting peer connection`);
        endCall();
      }
    }
  };

  /**
   * Handle incoming WebRTC offer
   */
  const handleIncomingOffer = useCallback(async (offer) => {
    try {
      console.group('📥 HANDLING INCOMING WEBRTC OFFER');
      console.log(`   Offer received from: ${remoteUserId}`);
      console.log(`   Media ready: ${mediaReady ? 'YES ✅' : 'NOT YET ⏳'}`);
      console.log(`   Current signaling state: ${peerConnectionRef.current?.signalingState}`);

      // ✅ FIX: If media is not ready, buffer the offer and wait
      if (!mediaReady) {
        console.log('   ⚠️ Media not ready yet, buffering offer...');
        pendingOfferRef.current = offer;
        console.log('   Offer buffered, will process once media is ready');
        console.groupEnd();
        return;
      }

      if (!peerConnectionRef.current) {
        console.log('   ⚠️ Peer connection not initialized, creating now...');
        initializeConnection();
      }

      console.log('   Setting remote description with offer');
      addLocalTracksToConnection(peerConnectionRef.current);
      await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(offer));
      console.log('   ✅ Remote description set successfully');

      console.log('   Creating answer...');
      const answer = await peerConnectionRef.current.createAnswer();
      await peerConnectionRef.current.setLocalDescription(answer);
      answerRef.current = answer;

      console.log('   📤 SENDING WEBRTC ANSWER BACK TO USER');
      console.log(`   To: ${remoteUserId}`);
      console.log(`   From: ${localUserId}`);
      console.log(`   CallId: ${callId}`);
      
      socket.emit('webrtc-answer', {
        callId,
        from: localUserId,
        to: remoteUserId,
        answer,
      });

      console.log('   ✅ Answer emitted successfully');
      console.log(`   Peer connection state: ${peerConnectionRef.current.connectionState}`);
      console.log(`   ICE connection state: ${peerConnectionRef.current.iceConnectionState}`);
      console.groupEnd();
    } catch (err) {
      console.error('❌ Failed to handle offer:', err);
      setError(err.message);
    }
  }, [remoteUserId, mediaReady, callId, localUserId, initializeConnection]);

  /**
   * Handle incoming WebRTC answer
   */
  const handleIncomingAnswer = async (answer) => {
    try {
      console.log('📥 Received WebRTC answer');
      console.log('   Signaling state:', peerConnectionRef.current?.signalingState);

      if (peerConnectionRef.current) {
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        console.log('✅ Answer received and remote description set');
        console.log('   Connection state:', peerConnectionRef.current.connectionState);
        console.log('   ICE connection state:', peerConnectionRef.current.iceConnectionState);
      }
    } catch (err) {
      console.error('❌ Failed to handle answer:', err);
      setError(err.message);
    }
  };

  /**
   * Handle ICE candidate
   */
  const handleICECandidate = async (candidate) => {
    try {
      if (peerConnectionRef.current && candidate) {
        await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        console.log('❄️ ICE candidate added');
      }
    } catch (err) {
      console.error('❌ Failed to add ICE candidate:', err);
    }
  };

  /**
   * When local stream becomes available, ensure it is attached to the peer connection.
   * This is important when the peer connection is created before getUserMedia completes.
   */
  useEffect(() => {
    if (localStream && peerConnectionRef.current) {
      console.log('✅ Local stream ready, ensuring tracks are attached to peer connection');
      addLocalTracksToConnection();
    }
  }, [localStream]);

  /**
   * Toggle audio mute
   */
  const toggleAudio = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  };

  /**
   * Toggle video (enable/disable camera)
   */
  const toggleVideo = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  /**
   * End call and cleanup
   */
  const endCall = () => {
    try {
      // Stop all tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (remoteStreamRef.current) {
        remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      }

      // Close peer connection
      if (peerConnectionRef.current) {
        peerConnectionRef.current.close();
        peerConnectionRef.current = null;
      }

      // Reset offer state
      hasSentOfferRef.current = false;

      // Clear state
      setLocalStream(null);
      setRemoteStream(null);
      setCallStatus('ended');
      setIsMuted(false);
      setIsVideoEnabled(true);

      // Notify remote peer
      socket.emit('end-call', {
        to: remoteUserId,
        callId,
      });

      console.log('⏹️ Call ended');
    } catch (err) {
      console.error('❌ Failed to end call:', err);
    }
  };

  /**
   * Process pending offer once media is ready
   */
  useEffect(() => {
    console.log(`\n📊 [Pending Offer Effect] mediaReady: ${mediaReady}, pendingOffer exists: ${pendingOfferRef.current ? 'YES' : 'NO'}`);
    
    if (mediaReady && pendingOfferRef.current) {
      console.log(`✅ [Pending Offer Effect] Media is now ready! Processing buffered offer...`);
      const bufferedOffer = pendingOfferRef.current;
      pendingOfferRef.current = null;
      handleIncomingOffer(bufferedOffer);
    } else if (!mediaReady) {
      console.log(`⏳ [Pending Offer Effect] Media NOT ready yet, waiting...`);
    } else if (!pendingOfferRef.current) {
      console.log(`💭 [Pending Offer Effect] No pending offer to process`);
    }
    console.log('');
  }, [mediaReady, handleIncomingOffer]);

  /**
   * Setup socket listeners for WebRTC signaling
   */
  useEffect(() => {
    if (!socket.connected) {
      console.log(`📡 [Socket Setup] Socket not connected, connecting now...`);
      socket.connect();
    }

    console.log(`\n📡 [Socket Setup] REGISTERING WEBRTC LISTENERS`);
    console.log(`   Call ID: ${callId}`);
    console.log(`   Local User: ${localUserId}`);
    console.log(`   Remote User: ${remoteUserId}`);
    console.log(`   Initiator: ${isInitiator}`);
    console.log(`   Media Ready: ${mediaReady}`);
    console.log(`   Socket connected: ${socket.connected}`);
    console.log(`\n`);

    // Listen for incoming offer (use callId to match signaling sessions)
    socket.on('webrtc-offer', ({ offer, from, callId: incomingCallId }, ack) => {
      console.log(`\n📥 WEBRTC OFFER RECEIVED`);
      console.log(`   From: ${from}`);
      console.log(`   CallId: ${incomingCallId} (expected: ${callId})`);
      console.log(`   Peer match: ${incomingCallId === callId ? '✅ YES' : '❌ NO'}`);

      if (typeof ack === 'function') {
        ack({ received: true, timestamp: Date.now() });
      }

      if (incomingCallId === callId) {
        handleIncomingOffer(offer);
      } else {
        console.warn(`⚠️ Offer received for different callId, ignoring`);
      }
    });

    // Peer readiness: remote has mounted call page and registered signaling listeners
    socket.on('peer-ready', ({ from, callId: incomingCallId }) => {
      console.log(`📡 Peer ready from ${from} (callId: ${incomingCallId})`);

      if (incomingCallId === callId) {
        setPeerReady(true);
      }
    });

    // Clear peer readiness when call ends
    socket.on('call-ended', ({ callId: endedCallId }) => {
      if (endedCallId === callId) {
        setPeerReady(false);
      }
    });

    // Listen for incoming answer
    socket.on('webrtc-answer', ({ answer, from, callId: incomingCallId }, ack) => {
      console.log('\n📥 WEBRTC ANSWER RECEIVED');
      console.log(`   From: ${from}`);
      console.log(`   CallId: ${incomingCallId} (expected: ${callId})`);
      console.log(`   Peer match: ${incomingCallId === callId ? '✅ YES' : '❌ NO'}`);

      if (typeof ack === 'function') {
        ack({ received: true, timestamp: Date.now() });
      }

      if (incomingCallId === callId) {
        handleIncomingAnswer(answer);
      } else {
        console.warn(`⚠️ Answer received for different callId, ignoring`);
      }
    });

    // Listen for ICE candidates
    socket.on('webrtc-ice-candidate', ({ candidate, from, callId: incomingCallId }, ack) => {
      if (typeof ack === 'function') {
        ack({ received: true, timestamp: Date.now() });
      }

      if (incomingCallId === callId) {
        console.log(`❄️ ICE candidate received from ${from}`);
        handleICECandidate(candidate);
      } else {
        console.warn(`⚠️ ICE candidate received for different callId, ignoring`);
      }
    });

    // Call accepted by mentor
    socket.on('call-accepted', ({ callId: acceptedCallId }) => {
      console.log(`\n✅ CALL ACCEPTED`);
      console.log(`   CallId: ${acceptedCallId}`);
      console.log(`   Expected: ${callId}`);
      console.log(`   Match: ${acceptedCallId === callId ? '✅ YES' : '❌ NO'}`);
      
      if (acceptedCallId === callId) {
        setCallStatus('accepted');
      }
    });

    // Call rejected by other side
    socket.on('call-rejected', ({ callId: rejectedCallId, reason }) => {
      if (rejectedCallId === callId) {
        console.log('❌ Call was rejected:', reason);
        setError(reason || 'Call rejected by the other user');
        setCallStatus('ended');
      }
    });

    // Call ended notification
    socket.on('call-ended', ({ callId: endedCallId }) => {
      if (endedCallId === callId) {
        console.log('⏹️ Call ended by remote peer');
        setCallStatus('ended');
      }
    });

    return () => {
      socket.off('webrtc-offer');
      socket.off('webrtc-answer');
      socket.off('webrtc-ice-candidate');
      socket.off('peer-ready');
      socket.off('call-accepted');
      socket.off('call-rejected');
      socket.off('call-ended');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteUserId, callId, mediaReady]);

  return {
    // Streams
    localStream,
    remoteStream,
    localStreamRef,
    remoteStreamRef,

    // Call management
    callStatus,
    error,
    mediaReady,  // ✅ EXPORT MEDIA READY STATUS
    peerReady, // ✅ Remote peer readiness status

    // Actions
    getLocalMedia,
    createAndSendOffer,
    handleIncomingOffer,
    handleIncomingAnswer,
    handleICECandidate,
    endCall,

    // Controls
    toggleAudio,
    toggleVideo,
    isMuted,
    isVideoEnabled,

    // Refs
    peerConnectionRef,
  };
};

export default useWebRTC;
