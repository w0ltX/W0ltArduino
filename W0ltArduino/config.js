window.W0LT_CONFIG = {
  API_BASE: "http://localhost/W0ltArduino/php",
  LAN_HINT: "http://192.168.1.X/W0ltArduino/php",
  TIMEOUT_MS: 8000,
  RETRY_INTERVAL_MS: 15000,
  DEFAULT_THEME: "light",
  P2P_ENABLED: true,
  P2P_ICE_SERVERS: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
  ],
  P2P_SYNC_DEBOUNCE_MS: 220
};
