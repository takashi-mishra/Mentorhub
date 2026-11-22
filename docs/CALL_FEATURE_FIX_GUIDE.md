# Video & Voice Call Feature - Fix Guide

## 🔴 Issues Fixed

### 1. **CallId Mismatch** (PRIMARY ISSUE)
**Problem:** When mentor accepted a call, the system was using different callIds on user and mentor side
- User generated a random callId locally
- Backend generated its own callId  
- Mentor received backend's callId
- WebRTC signaling used mismatched callIds → Call ended immediately

**Solution:** User now generates callId and shares it with backend:
- User creates unique `callId` in MentorDetails before emitting "call-user"
- User passes callId to CallPage via navigation state
- Backend receives and uses the user-provided callId
- Mentor receives same callId from backend
- Both sides use identical callId for WebRTC signaling

### 2. **CallPage Using Generated CallId Instead of Passed One**
**Problem:** CallPage always generated a NEW callId, even when a callId was passed from navigation state
```javascript
// BEFORE (WRONG)
const callId = useMemo(
  () => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  []
);

// AFTER (FIXED)
const callId = useMemo(
  () => passedCallId || `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  [passedCallId]
);
```

### 3. **Missing CallId in Dashboard Navigation**
**Problem:** When mentor accepted the call, the callId from the popup wasn't passed to CallPage
```javascript
// BEFORE (WRONG)
navigate("/call", {
  state: {
    callType: incomingCall.callType,
    remoteUserId: incomingCall.callerId,
    remoteUserName: incomingCall.callerName,
    role: "mentor",
    // Missing callId!
  },
});

// AFTER (FIXED)
navigate("/call", {
  state: {
    callType: incomingCall.callType,
    remoteUserId: incomingCall.callerId,
    remoteUserName: incomingCall.callerName,
    role: "mentor",
    callId: incomingCall.callId,  // ✅ Now passed
  },
});
```

### 4. **Incorrect isInitiator Logic**
**Problem:** mentors were marked as initiators when they shouldn't be
```javascript
// BEFORE (WRONG)
const isInitiator = role === 'user';

// AFTER (FIXED)
const isInitiator = role === 'user' && !passedCallId;
// Only initiator if role is user AND no existing callId from backend
```

### 5. **Missing call-accepted Socket Listener**
**Problem:** useWebRTC hook wasn't listening for "call-accepted" event from mentor
**Solution:** Added listener for "call-accepted" event to update call status

### 6. **Socket Join Event Race Condition**
**Problem:** usePresence hook used `socket.once('connect')` which wouldn't fire if socket was already connected
```javascript
// BEFORE (WRONG)
socket.once('connect', () => {
  socket.emit('user_join', ...);
});

// AFTER (FIXED)
if (socket.connected) {
  emitJoinEvent();  // Emit immediately if already connected
} else {
  socket.once('connect', () => {
    emitJoinEvent();  // Wait for connection if not connected yet
  });
}
```

---

## ✅ Files Modified

1. **[FrontEnd/src/Pages/CallPage.jsx](FrontEnd/src/Pages/CallPage.jsx)**
   - Use passed callId if available
   - Generate new callId only if none provided
   - Fixed isInitiator logic

2. **[FrontEnd/src/Pages/Dashboard.jsx](FrontEnd/src/Pages/Dashboard.jsx)**
   - Pass callId to CallPage when mentor accepts call

3. **[FrontEnd/src/hooks/useWebRTC.js](FrontEnd/src/hooks/useWebRTC.js)**
   - Added "call-accepted" socket event listener
   - Properly set callStatus when call is accepted

4. **[FrontEnd/src/Components/Mentor list/MentorDetails.jsx](FrontEnd/src/Components/Mentor\ list/MentorDetails.jsx)**
   - Generate unique callId before emitting "call-user"
   - Pass callId to CallPage in navigation state

5. **[FrontEnd/src/hooks/usePresence.js](FrontEnd/src/hooks/usePresence.js)**
   - Fixed socket connection logic
   - Emit join event immediately if already connected

6. **[Mentors/Src/socket/mentor.socket.js](Mentors/Src/socket/mentor.socket.js)**
   - Accept and use provided callId from user
   - Include callId in "incoming-call" event sent to mentor

---

## 🧪 How to Test

### Test Case 1: User to Mentor Video Call
1. **Open User Session**
   - Login as user on localhost:5173
   - Navigate to a mentor's profile

2. **Open Mentor Session**
   - In another browser/tab, login as mentor
   - Go to Dashboard (/dashboard)

3. **Initiate Video Call**
   - Click "Video Call" button on mentor's profile
   - Wait for popup to appear on mentor's dashboard
   - Check browser console:
     ```
     📨 Emitting call-user event { ..., callId: "1234567890-abcde" }
     ☎️ Call from userId to mentorId. CallId: 1234567890-abcde
     ✅ Call notification sent to mentor
     ```

4. **Accept Call**
   - Mentor clicks "Accept" on the popup
   - Both sides should navigate to call screen
   - User's callId should match mentor's callId in console

5. **Verify Connection**
   - Wait for video streams to appear
   - Both video feeds should display
   - Status should show "✅ Connected"

### Test Case 2: User to Mentor Voice Call
- Repeat Test Case 1 but click "Voice Call" instead
- Should work identically but audio-only

### Test Case 3: Call Rejection
1. User initiates video call
2. Mentor clicks "Reject"
3. Both sides should show rejection message
4. User should navigate back to mentor profile

### Test Case 4: Call Ending
1. Establish a successful video call
2. One side clicks "End Call"
3. Both sides should disconnect
4. Both should navigate back to previous screen

---

## 🔍 Debugging Tips

### If Call Still Ends Immediately:
1. **Check Browser Console**
   - Look for "Connection state" logs
   - Should show: idle → connecting → connected
   - Should NOT show "failed" or "disconnected"

2. **Check Network Tab**
   - Verify WebRTC signaling is flowing:
     - `webrtc-offer` being sent
     - `webrtc-answer` being received
     - `webrtc-ice-candidate` events flowing

3. **Check Server Logs**
   - Mentor Server (port 8000) should show socket events
   - User should be registered in onlineUsers

### If Call Popup Doesn't Appear on Mentor Dashboard:
1. Verify mentor is logged in and on dashboard
2. Check if mentor socket has joined their room:
   - Look for "MENTOR {id} presence registered" in console
3. Verify mentor's socket ID is in the onlineUsers map

### If No Video/Audio Streams:
1. Check browser's media permissions
2. Verify camera/microphone is working
3. Check if getLocalMedia succeeded in console

---

## 📊 Call Flow Diagram

```
USER                          BACKEND                         MENTOR
 |                               |                              |
 |--generate callId------------->|                              |
 |--emit "call-user"----------->[create CallSession]            |
 |--navigate to /call         with callId                       |
 |  (with callId in state)       |                              |
 |                        emit "incoming-call"                  |
 |                      (with backend callId)----->show popup   |
 |                               |                              |
 |<-----call-accepted event------|<--accept clicked             |
 |                               |--navigate to /call           |
 |                               |   (with backend callId)      |
 |                               |                              |
 |--send webrtc-offer-------->forward to mentor--->receive      |
 |                               |                              |
 |<--receive webrtc-answer--<--forward from mentor             |
 |                               |                              |
 |<--receive ICE candidates--<--forward from mentor            |
 |                               |                              |
 |===== WebRTC Connection Established (Same CallId) =====
 |                               |                              |
 |<========== Video/Audio Streams ==========>|
 |                               |                              |
```

---

## 🚀 Expected Results After Fixes

- ✅ Calls no longer disconnect immediately after accept
- ✅ Both user and mentor see each other's video/audio
- ✅ Call controls (mute, video toggle, end) work properly
- ✅ Voice and video calls use same signaling mechanism
- ✅ Proper WebRTC connection lifecycle

---

## 📝 Notes

- All callIds are now unique and consistent across both sides
- Socket rooms ensure events reach the correct recipients
- usePresence ensures both users/mentors register before initiating calls
- No more race conditions with socket connection state
