# 🔌 MentorProfile Integration Code

## Complete Code to Add Chat Button

Here's the exact code you need to add to your **MentorProfile.jsx** to enable the chat functionality.

---

## Step 1: Add useNavigate Hook at Top

```jsx
import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";  // ← Added useNavigate
import axios from "axios";
import { toast } from "react-toastify";
import { motion } from "framer-motion";
import "./Profile.css";

// ✅ Import useAuth hook to get current user
import { useAuth } from "../context/useAuth"; // Adjust path as needed
```

---

## Step 2: Add These State & Hook Calls in Component

```jsx
const MentorProfile = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth(); // Get current logged-in user
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // ... existing code ...
```

---

## Step 3: Add This Function to Handle Chat Navigation

```jsx
const handleStartChat = () => {
  // Validate current user is logged in
  if (!currentUser || !currentUser._id) {
    toast.error("Please login to start a chat");
    navigate("/login");
    return;
  }

  // Validate mentor data is loaded
  if (!profileData || !profileData._id) {
    toast.error("Unable to load mentor information");
    return;
  }

  // Navigate to chat with required data
  navigate('/chat', {
    state: {
      userId: currentUser._id,              // Current logged-in user
      mentorId: profileData._id,            // Mentor being viewed
      userName: currentUser.name || "User", // Current user's name
      mentorName: profileData.name,         // Mentor's name
      chatData: {
        mentorImage: profileData.profileThumbnail, // Mentor's profile pic
        mentorDomain: profileData.domain     // Optional: mentor's domain
      }
    }
  });
};
```

---

## Step 4: Add Chat Button in JSX

Find the section where you have action buttons (like edit profile, logout, etc.) and add:

```jsx
{/* Existing buttons area */}
<div className="action-buttons">
  <button 
    onClick={handleStartChat}
    className="startChatButton"
    title={`Start chat with ${profileData?.name}`}
  >
    💬 Start Chat with {profileData?.name}
  </button>
  
  {/* ... other buttons like edit, video call, etc ... */}
</div>
```

---

## Step 5: Add These CSS Styles to Profile.css

```css
/* Chat Button Styling */
.startChatButton {
  padding: 12px 24px;
  background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 2px 8px rgba(99, 102, 241, 0.3);
  margin-right: 12px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.startChatButton:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4);
}

.startChatButton:active {
  transform: translateY(0);
}

/* Mobile responsive */
@media (max-width: 768px) {
  .startChatButton {
    width: 100%;
    margin-right: 0;
    margin-bottom: 8px;
  }
}
```

---

## Complete Minimal Example

```jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { motion } from "framer-motion";
import { useAuth } from "../context/useAuth";
import "./Profile.css";

const MentorProfile = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);

  const mentorToken = localStorage.getItem("mentorToken");

  useEffect(() => {
    if (!mentorToken) {
      navigate("/mentorloginform");
      toast.error("Please login as mentor first");
      return;
    }
    fetchMentorProfile();
  }, [mentorToken, navigate]);

  const fetchMentorProfile = async () => {
    try {
      setLoading(true);
      const response = await axios.get(
        "http://localhost:3000/mentors/mentorRegister/mentorProfile",
        {
          headers: {
            Authorization: `Bearer ${mentorToken}`,
          },
        }
      );
      const data = response.data.mentor || response.data.data || response.data;
      setProfileData(data);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching profile:", error);
      toast.error("Failed to load mentor profile");
      setLoading(false);
    }
  };

  // ✅ NEW: Handle start chat
  const handleStartChat = () => {
    if (!currentUser || !currentUser._id) {
      toast.error("Please login to start a chat");
      navigate("/login");
      return;
    }

    if (!profileData || !profileData._id) {
      toast.error("Unable to load mentor information");
      return;
    }

    navigate('/chat', {
      state: {
        userId: currentUser._id,
        mentorId: profileData._id,
        userName: currentUser.name || "User",
        mentorName: profileData.name,
        chatData: {
          mentorImage: profileData.profileThumbnail,
          mentorDomain: profileData.domain
        }
      }
    });
  };

  if (loading) {
    return (
      <div className="profile-container">
        <div className="profile-wrapper">
          <p>Loading mentor profile...</p>
        </div>
      </div>
    );
  }

  if (!profileData) {
    return (
      <div className="profile-container">
        <div className="profile-wrapper">
          <p>Unable to load mentor profile data.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-container">
      <motion.div
        className="profile-wrapper"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        {/* Profile Header */}
        <div className="profile-header">
          <div className="profile-image-container">
            <img
              src={profileData.profileThumbnail || "/default-profile.svg"}
              alt={profileData.name}
              className="profile-image"
            />
            {profileData.isVerified && (
              <div className="verified-badge">
                <span className="verified-icon">✓</span>
              </div>
            )}
          </div>

          <div className="profile-header-info">
            <h1 className="profile-name">{profileData.name}</h1>
            {profileData.isVerified && (
              <div className="verified-status">
                <span>Verified Mentor</span>
              </div>
            )}
            <p className="profile-email">{profileData.email}</p>
            <p className="profile-domain">{profileData.domain}</p>
          </div>
        </div>

        {/* ✅ NEW: Action Buttons */}
        <div className="action-buttons">
          <button 
            onClick={handleStartChat}
            className="startChatButton"
          >
            💬 Start Chat
          </button>
          
          <button 
            onClick={() => {/* Video call handler */}}
            className="videoCallButton"
          >
            📹 Video Call
          </button>
          
          <button 
            onClick={() => {/* Edit profile handler */}}
            className="editButton"
          >
            ✏️ Edit Profile
          </button>
        </div>

        {/* Rest of profile info */}
        <div className="profile-details">
          <h2>Professional Details</h2>
          <p><strong>Experience:</strong> {profileData.yearOfExperience} years</p>
          <p><strong>Skills:</strong> {profileData.skills?.join(", ")}</p>
          <p><strong>About:</strong> {profileData.aboutYourself}</p>
        </div>
      </motion.div>
    </div>
  );
};

export default MentorProfile;
```

---

## What Happens When User Clicks "Start Chat"

```
1. handleStartChat() is called
   ↓
2. Validate:
   - User is logged in
   - Profile data is loaded
   ↓
3. Navigate to /chat route with data:
   {
     userId: "64f5a1b2c3d4e5f6g7h8i9j0",
     mentorId: "64f5a1b2c3d4e5f6g7h8i9j1",
     userName: "John Doe",
     mentorName: "Sarah Chen",
     chatData: {
       mentorImage: "https://...",
       mentorDomain: "Software Engineering"
     }
   }
   ↓
4. Chat.jsx mounts:
   - Validates data
   - Connects to Socket.IO
   - Emits user_join event
   - Emits join_chat event
   ↓
5. Backend receives join_chat:
   - Creates unique chatRoomId
   - Checks if mentor is online
   - Broadcasts chat_room_joined
   ↓
6. Chat UI becomes active:
   - Input field enabled
   - Messages can be sent
   - Typing indicator works
```

---

## Troubleshooting

### Issue: Chat button not showing
**Solution**: Check that `currentUser` is properly loaded from `useAuth()` hook

```jsx
// Debug in console:
console.log('Current User:', currentUser);
console.log('Profile Data:', profileData);
```

### Issue: Clicking chat button does nothing
**Solution**: Check browser Navigation worked

```jsx
// Add logging to handleStartChat:
const handleStartChat = () => {
  console.log('Chat button clicked');
  console.log('Current User:', currentUser);
  console.log('Mentor Data:', profileData);
  // ... rest of function
};
```

### Issue: Chat page loads but shows "mentor offline"
**Solution**: 
1. Check backend is running: `npm start` in Mentors folder
2. Check mentor is connected to Socket.IO
3. Check browser console for socket errors

```jsx
// In Chat.jsx console, check:
socket.connected // should be true
socket.id // should show socket ID
```

---

## Alternative: For Mentor Listing Page

If you also want a chat button on the mentor listing/search page:

```jsx
// In your mentor card component
const MentorCard = ({ mentor, currentUser }) => {
  const navigate = useNavigate();

  const handleStartChat = () => {
    if (!currentUser?._id) {
      toast.error("Please login first");
      return;
    }

    navigate('/chat', {
      state: {
        userId: currentUser._id,
        mentorId: mentor._id,
        userName: currentUser.name,
        mentorName: mentor.name,
        chatData: {
          mentorImage: mentor.profileThumbnail
        }
      }
    });
  };

  return (
    <div className="mentor-card">
      <img src={mentor.profileThumbnail} alt={mentor.name} />
      <h3>{mentor.name}</h3>
      <p>{mentor.domain}</p>
      <button onClick={handleStartChat} className="startChatButton">
        💬 Chat
      </button>
    </div>
  );
};
```

---

## Required Environment Variables

Make sure these are set in your `.env` files:

**FrontEnd/.env.local**
```
VITE_SOCKET_URL=http://localhost:8000
```

**Mentors/.env**
```
PORT=8000
MONGODB_URI=mongodb://localhost:27017/ecommerce
JWT_SECRET=your_secret_key
```

---

## Testing the Integration

1. **Start Backend**:
   ```bash
   cd Mentors
   npm start
   ```

2. **Start Frontend**:
   ```bash
   cd FrontEnd
   npm run dev
   ```

3. **Test**:
   - Login as User
   - Navigate to any mentor's profile
   - Click "Start Chat" button
   - Should open chat page
   - Should show "Connected to chat!" message

---

**That's it! Your chat system is now integrated! 🚀**
