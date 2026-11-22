import React from "react";
import { useLocation } from "react-router-dom";
import Chat from "./Chat";

const ChatPage = () => {
  const { state } = useLocation();
  const { callData, role } = state || {};

  // Data may come from MentorDetails navigation or Dashboard
  const userId = callData?.userId;
  const mentorId = callData?.mentorId;
  const userName = callData?.userName;
  const mentorName = callData?.mentorName;
  const mentorImage = callData?.mentorImage;
  const mentorDomain = callData?.mentorDomain;

  if (!userId || !mentorId) {
    return <div>Invalid chat data</div>;
  }

  return (
    <Chat
      userId={userId}
      mentorId={mentorId}
      userName={userName}
      mentorName={mentorName}
      role={role || "user"}
      mentorImage={mentorImage}
      mentorDomain={mentorDomain}
    />
  );
};

export default ChatPage;