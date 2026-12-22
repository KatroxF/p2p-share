// WebRTC connection setup. The offer, answer and ICE messages travel through signaling.
// Add ?relay to the page address to force all traffic through the TURN server (for testing).
const FORCE_RELAY = new URLSearchParams(location.search).has("relay");

export function createPeerConnection(signaling, iceServers, onStateChange) {
  const pc = new RTCPeerConnection({
    iceServers,
    iceTransportPolicy: FORCE_RELAY ? "relay" : "all",
  });
  pc.pendingCandidates = [];

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      signaling.send({ type: "ice", candidate: event.candidate });
    }
  };
  pc.onconnectionstatechange = () => onStateChange(pc.connectionState);
  return pc;
}

export async function makeOffer(pc, signaling) {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  signaling.send({ type: "offer", sdp: pc.localDescription });
}

export async function handleSignal(pc, signaling, message) {
  if (message.type === "offer") {
    await pc.setRemoteDescription(message.sdp);
    await flushCandidates(pc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    signaling.send({ type: "answer", sdp: pc.localDescription });
  } else if (message.type === "answer") {
    await pc.setRemoteDescription(message.sdp);
    await flushCandidates(pc);
  } else if (message.type === "ice") {
    // A candidate can arrive before the remote description is set, so hold it until then.
    if (pc.remoteDescription) {
      await pc.addIceCandidate(message.candidate);
    } else {
      pc.pendingCandidates.push(message.candidate);
    }
  }
}

async function flushCandidates(pc) {
  for (const candidate of pc.pendingCandidates) {
    await pc.addIceCandidate(candidate);
  }
  pc.pendingCandidates = [];
}

// Returns "direct", "relay" or "unknown". Useful for comparing P2P and TURN speeds later.
export async function getConnectionType(pc) {
  const stats = await pc.getStats();
  let pair = null;

  stats.forEach((report) => {
    if (report.type === "transport" && report.selectedCandidatePairId) {
      pair = stats.get(report.selectedCandidatePairId);
    }
  });
  if (!pair) {
    stats.forEach((report) => {
      if (report.type === "candidate-pair" && report.nominated && report.state === "succeeded") {
        pair = report;
      }
    });
  }
  if (!pair) return "unknown";

  const local = stats.get(pair.localCandidateId);
  const remote = stats.get(pair.remoteCandidateId);
  const relayed = local?.candidateType === "relay" || remote?.candidateType === "relay";
  return relayed ? "relay" : "direct";
}