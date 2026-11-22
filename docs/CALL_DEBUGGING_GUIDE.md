# Call Feature Debugging - Step by Step

## ✅ Improved Debugging Logs Added

I've added comprehensive logging to both frontend and backend to track the exact flow. Here's what to monitor:

---

## 🔍 Step-by-Step Debugging

### **Step 1: Verify Mentor Login & Registration**

**What to check in Browser Console (Mentor Dashboard):**

1. Look for this message when dashboard loads:
   ```
   👀 Dashboard mounting, retrieved mentorId:  <MENTOR_ID>  socket.connected= true
   ```
   
2. Then look for:
   ```
   🔔 Emitting mentor_join with mentorId: <MENTOR_ID>
   ✅ mentor_join emitted successfully
   ```

**If you DON'T see these messages:**
- ❌ Mentor is not logged in
- ❌ mentorId is not saved in localStorage
- ❌ Solution: Have mentor login again and verify mentorId is saved

**If you see `socket.connected= false`:**
- ❌ Socket is not connecting to port 8000
- ❌ Solution: Check if Mentor Server is running (see below)

---

### **Step 2: Verify Mentor Server is Running**

**In Mentor Server Console (port 8000), look for:**

1. When mentor_join is received:
   ```
   👤 MENTOR JOIN EVENT
      Mentor ID: <MENTOR_ID>
      Role: mentor
      Socket ID: xyz123
      ✅ Mentor registered in onlineUsers
      📊 Total active users: 1
      📊 Current online keys: [<MENTOR_ID>]
   ```

**If you DON'T see this:**
- ❌ Mentor login message isn't reaching server
- ❌ Socket connection might be broken
- ❌ Solution: Check browser console for errors

---

### **Step 3: User Initiates Call**

**In User Browser Console, look for:**

```
📞 INITIATING VIDEO CALL
   From User: <USER_ID> (<USER_NAME>)
   To Mentor: <MENTOR_ID> (<MENTOR_NAME>)
   Socket connected: true
   Generated callId: 1705234560000-xyz123

📨 Emitting 'call-user' event to backend
   ✅ 'call-user' emitted successfully
   Navigating to call page...
```

**If you see an error instead:**
```
Call Failed: Mentor is offline. Please try again later.
```
- ❌ Mentor is NOT registered on server
- ✅ Go back to **Step 1** and verify mentor registration

---

### **Step 4: Backend Receives Call Request**

**In Mentor Server Console, look for:**

```
📞 INCOMING CALL REQUEST
   From: <USER_ID> (<USER_NAME>)
   To Mentor: <MENTOR_ID>
   Type: video
   CallId: 1705234560000-xyz123
   Session created: <SESSION_ID>

📌 DEBUGGING INFO:
   Attempting to find mentor: <MENTOR_ID>
   Active online users: [<MENTOR_ID>]
   Mentor found: YES
   Mentor Socket ID: abc123def456...
   Mentor Role: mentor

✅ Call notification SENT to mentor socket: abc123def456...
   Room broadcast to: <MENTOR_ID>
```

**If you see "Mentor found: NO":**
- ❌ Mentor is in onlineUsers array but has wrong format
- ✅ Will need to check what went wrong in Step 2

---

### **Step 5: Mentor Receives Call Popup**

**In Mentor Browser Console, look for:**

```
🔔 Socket signal received (incoming-call): 
   callId: 1705234560000-xyz123
   callerName: <USER_NAME>
   callType: video
```

**If you DON'T see this message but all previous steps were OK:**
- ❌ Socket.io message delivery issue
- ❌ Possibility: Socket ID changed in Step 2
- ✅ Try refreshing mentor dashboard and retrying

---

## 🎯 Complete Test Flow

### **Terminal 1: Mentor Server**
```bash
cd c:\Users\yoges\OneDrive\Desktop\Ecommerce-Project\Mentors
node Server.js
```
✅ Should show: `🚀 Mentor Server running on port 8000`

### **Terminal 2: Frontend**
```bash
cd c:\Users\yoges\OneDrive\Desktop\Ecommerce-Project\FrontEnd
npm run dev
```
✅ Should show: `Local: http://localhost:5173`

### **Browser 1: Mentor Login**
1. Go to `http://localhost:5173`
2. Click "Mentor Login"
3. Login with mentor credentials
4. Navigate to `/dashboard`
5. **Check console for mentor_join logs**

### **Browser 2: User Login**
1. Go to `http://localhost:5173`
2. Login as user
3. Find mentor profile
4. **Check console logs from Step 3**

### **Trigger Call**
1. User clicks "Video Call" on mentor profile
2. **Check all console logs in correct order**
3. Look for incoming-call popup on mentor dashboard

---

## 🔧 If Call Popup Still Doesn't Appear

### **Checklist:**

- [ ] Mentor Server is running on port 8000
- [ ] Both browser windows show "socket.connected = true"
- [ ] Mentor shows in "Current online keys" on server
- [ ] User sees call-user emitted successfully
- [ ] Server shows "Call notification SENT"
- [ ] Mentor received "incoming-call" signal

### **If all above are checked but still no popup:**

1. **Check if Dashboard listeners are attached:**
   Open mentor browser console and type:
   ```javascript
   // This should not throw an error
   socket.listeners('incoming-call')
   ```

2. **Check socket in browser DevTools:**
   - Network tab → WS (WebSocket)
   - Look for `socket.io` connection to `localhost:8000`
   - Should show `101 Switching Protocols`

3. **Restart everything:**
   ```bash
   # Kill all terminals
   # Restart Mentor Server
   # Refresh both browsers
   # Try again
   ```

---

## 📝 Sample Output When Working Correctly

### **Mentor Browser Console:**
```
✅ Socket connected: HhFb9o11vwj5Bw-2AAAB
👀 Dashboard mounting, retrieved mentorId: 507f1f77bcf86cd799439012
🔔 Emitting mentor_join with mentorId: 507f1f77bcf86cd799439012
🔌 Socket connected, now registering mentor
✅ mentor_join emitted successfully
🔔 Socket signal received (incoming-call): {callId: "1705234560000-xyz123", callerId: "507f1f77bcf86cd799439010", callerName: "John Doe", callType: "video", timestamp: "2026-03-03T..."}
```

### **Mentor Server Console:**
```
👤 MENTOR JOIN EVENT
   Mentor ID: 507f1f77bcf86cd799439012
   Role: mentor
   Socket ID: abc123def456...
   ✅ Mentor registered in onlineUsers
   📊 Total active users: 1
   📊 Current online keys: [507f1f77bcf86cd799439012]

📞 INCOMING CALL REQUEST
   From: 507f1f77bcf86cd799439010 (John Doe)
   To Mentor: 507f1f77bcf86cd799439011
   Type: video
   CallId: 1705234560000-xyz123
   ...✅ Call notification SENT to mentor socket...
```

### **User Browser Console:**
```
📞 INITIATING VIDEO CALL
   From User: 507f1f77bcf86cd799439010 (John Doe)
   To Mentor: 507f1f77bcf86cd799439011 (Jane Smith)
   Socket connected: true
   Generated callId: 1705234560000-xyz123

📨 Emitting 'call-user' event to backend
   ✅ 'call-user' emitted successfully
   Navigating to call page...
```

---

## ❓ Still Not Working?

**Tell me:**
1. What do you see in **Mentor Browser Console** when dashboard loads?
2. What do you see in **Mentor Server Console** when user initiates call?
3. Does the error message appear? What does it say?
4. Are there any red errors in the console?

**Share these logs and I can pinpoint the exact issue!**
