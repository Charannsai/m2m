export default function Home() {
  return (
    <main>
      <h1>Adaptive Privacy Messaging — Coordination Service</h1>
      <p>
        This service handles OTP authentication, device registration, encrypted
        packet relaying, presence, and push dispatch. It never stores plaintext
        message content.
      </p>
      <ul>
        <li><code>POST /api/auth/request-otp</code></li>
        <li><code>POST /api/auth/verify-otp</code></li>
        <li><code>GET  /api/directory/lookup?phone=...</code></li>
        <li><code>POST /api/devices/push-token</code></li>
        <li><code>POST /api/relay/enqueue</code> (HTTP fallback for SMS-bridged peers)</li>
        <li><code>GET  /api/relay/pending</code></li>
        <li><code>WS   ws://host:RELAY_PORT</code> (realtime socket)</li>
      </ul>
    </main>
  );
}
