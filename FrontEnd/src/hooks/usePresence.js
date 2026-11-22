import { useEffect } from 'react';
import socket from '../Socket/socket';

/**
 * Hook to register user/mentor presence when app starts
 */
const usePresence = () => {
  useEffect(() => {
    const userId = localStorage.getItem('userId') || localStorage.getItem('mentorId');
    const userName = localStorage.getItem('userName') || localStorage.getItem('mentorName');
    const role = localStorage.getItem('mentorId') ? 'mentor' : 'user';

    if (userId && userName) {
      // Ensure socket is connected
      if (!socket.connected) {
        socket.connect();
      }

      // Function to emit join event
      const emitJoinEvent = () => {
        if (role === 'mentor') {
          socket.emit('mentor_join', {
            userId,
            role: 'mentor',
            mentorName: userName,
          });
          console.log(`👤 MENTOR ${userId} presence registered`);
        } else {
          socket.emit('user_join', {
            userId,
            role: 'user',
          });
          console.log(`👤 USER ${userId} presence registered`);
        }
      };

      // If already connected, emit immediately
      if (socket.connected) {
        emitJoinEvent();
      } else {
        // Otherwise, wait for connection
        socket.once('connect', () => {
          console.log(`✅ ${role.toUpperCase()} ${userId} connected to socket`);
          emitJoinEvent();
        });
      }
    }

    return () => {
      // Don't disconnect on unmount - keep session alive
    };
  }, []);
};

export default usePresence;
