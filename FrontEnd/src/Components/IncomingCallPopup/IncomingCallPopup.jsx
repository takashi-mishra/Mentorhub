import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { Video, Phone, X, Check } from 'lucide-react';
import styles from './IncomingCallPopup.module.css';

/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║         INCOMING CALL POPUP                                   ║
 * ║   Displayed to mentor when a user initiates a call            ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

const IncomingCallPopup = ({ callerName, callType, onAccept, onReject }) => {
  return (
    <motion.div
      className={styles.overlay}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className={styles.container}
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      >
        <h3>Incoming {callType} call</h3>
        <p>
          <strong>{callerName}</strong> is calling you
        </p>

        <div className={styles.controls}>
          <button
            className={styles.acceptBtn}
            onClick={() => onAccept(callType)}
          >
            {callType === 'video' ? <Video size={20} /> : <Phone size={20} />}
            Accept
          </button>
          <button className={styles.rejectBtn} onClick={onReject}>
            <X size={20} />
            Reject
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default IncomingCallPopup;
