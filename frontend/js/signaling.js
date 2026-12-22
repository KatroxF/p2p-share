// Talks to the FastAPI signaling server. Only small setup messages go through here.
export async function createRoom() {
  let response;
  try {
    response = await fetch("/rooms", { method: "POST" });
  } catch {
    throw new Error("Cannot reach the server. Open this page from the FastAPI server (http://localhost:8000) and check that it is running.");
  }
  if (response.status === 429) {
    throw new Error("Too many rooms created. Wait a minute and try again.");
  }
  if (!response.ok) {
    throw new Error(`The server returned error ${response.status} when creating the room. Check the server terminal for details.`);
  }
  const data = await response.json();
  return data.code;
}

export function openSignaling(code, { onMessage, onClose }) {
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  const socket = new WebSocket(`${protocol}://${location.host}/ws/${code}`);

  socket.onmessage = (event) => onMessage(JSON.parse(event.data));
  socket.onclose = (event) => onClose(event);

  return {
    send(message) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      }
    },
    close() {
      socket.close();
    },
  };
}

// Asks the server for STUN/TURN servers. TURN passwords are short-lived and made by the backend.
// If the request fails, fall back to STUN only so the app still works on friendly networks.
export async function loadIceServers() {
  try {
    const response = await fetch("/turn-credentials");
    if (!response.ok) throw new Error("bad status");
    const data = await response.json();
    return data.ice_servers;
  } catch {
    return [{ urls: ["stun:stun.l.google.com:19302"] }];
  }
}