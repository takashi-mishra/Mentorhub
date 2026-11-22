import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import VideoCall from '../Components/VideoCall/VideoCall';
import VoiceCall from '../Components/VoiceCall/VoiceCall';

/**
 * A simple wrapper page that initializes either a video or voice call
 * using the state passed via navigation.
 */

const CallPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { callType, remoteUserId, remoteUserName, role, callId: passedCallId } = location.state || {};

  // Use passed callId if available (for incoming calls), otherwise generate new one
  const [callId] = useState(() => passedCallId || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);

  if (!callType || !remoteUserId) {
    // No valid data, redirect back
    navigate('/');
    return null;
  }

  const localUserId = localStorage.getItem('userId') || localStorage.getItem('mentorId');

  // When navigating to the call page, we explicitly pass whether this side initiated the call.
  // This avoids treating a user as non-initiator just because a callId already exists.
  const isInitiator = location.state?.isInitiator ?? (role === 'user');

  const handleEnd = () => {
    navigate(-1); // go back to previous page
  };

  return (
    <div style={{ width: '100%', height: '100vh' }}>
      {callType === 'video' ? (
        <VideoCall
          callId={callId}
          localUserId={localUserId}
          remoteUserId={remoteUserId}
          remoteUserName={remoteUserName}
          onEndCall={handleEnd}
          isInitiator={isInitiator}
        />
      ) : (
        <VoiceCall
          callId={callId}
          localUserId={localUserId}
          remoteUserId={remoteUserId}
          remoteUserName={remoteUserName}
          onEndCall={handleEnd}
          isInitiator={isInitiator}
        />
      )}
    </div>
  );
};

export default CallPage;
