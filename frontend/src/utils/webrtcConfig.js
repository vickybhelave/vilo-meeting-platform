/**
 * WebRTC configuration with Google STUN servers and Open Relay TURN servers
 * Enables seamless peer-to-peer audio/video connection even across Cellular NAT and Firewalls.
 */
export const rtcConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.services.mozilla.com' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    {
      urls: [
        'turn:standard.relay.metered.ca:80',
        'turn:standard.relay.metered.ca:443',
        'turn:standard.relay.metered.ca:443?transport=tcp',
      ],
      username: 'e78dca9dc9b5fbb240742f9b',
      credential: 'K8tQ5U64V1s+vA2F',
    },
  ],
  iceCandidatePoolSize: 10,
};
