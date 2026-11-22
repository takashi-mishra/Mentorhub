import React, { createContext, useEffect, useState } from "react";
import socket from "../Socket/socket";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState(null);

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    setToken(null);
    setUser(null);
    setError(null);
  };

  const fetchProfile = async (tok = token) => {
    if (!tok) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("http://localhost:3000/users/userRegister/user-Profile", {
        headers: {
          Authorization: `Bearer ${tok}`,
        },
        credentials: "include",
      });

      if (!res.ok) {
        if (res.status === 401) {
          logout();
        }
        throw new Error("Failed to fetch profile");
      }

      const data = await res.json();
      // API shape might be { user: user } or { data: user } or directly user
      const userPayload = data?.user || data?.data || data;
      // If the API wrapped the user object (e.g., { user: { ... } }), unwrap it
      setUser(userPayload?.user || userPayload);
    } catch (err) {
      console.error("Auth fetch error:", err);
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const login = async (newToken) => {
    if (!newToken) return;
    // Store token to localStorage
    localStorage.setItem("token", newToken);
    setToken(newToken);
    await fetchProfile(newToken);
  };

  // Update localStorage when user data is set
  useEffect(() => {
    if (user) {
      // Store user ID (handle different possible field names)
      const userId = user._id || user.id || user.userId;
      const userName = user.name || user.username || user.email?.split('@')[0];
      
      if (userId) localStorage.setItem("userId", userId);
      if (userName) localStorage.setItem("userName", userName);

      // ✅ REGISTER USER ON SOCKET FOR WEBRTC SIGNALING
      if (userId && !socket.connected) {
        socket.connect();
      }

      if (socket.connected) {
        console.log(`📡 Registering user on socket: ${userId}`);
        socket.emit("user_join", {
          userId: userId,
          role: "user",
          userName: userName,
        });
        console.log(`✅ User registered for WebRTC signaling`);
      } else {
        // Wait for connection, then register
        const onConnect = () => {
          console.log(`📡 Socket connected, registering user: ${userId}`);
          socket.emit("user_join", {
            userId: userId,
            role: "user",
            userName: userName,
          });
          socket.off('connect', onConnect);
        };
        socket.on('connect', onConnect);
      }
    }
  }, [user]);

  // On mount, if token exists, fetch profile
  useEffect(() => {
    if (token) {
      fetchProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, loading, error }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext; 
