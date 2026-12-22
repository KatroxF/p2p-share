import { createRoom, openSignaling, loadIceServers } from "./signaling.js";
import { createPeerConnection, makeOffer, handleSignal, getConnectionType } from "./webrtc.js";
import { sendFile } from "./sender.js";
import { createReceiver } from "./receiver.js";
import * as ui from "./ui.js";

let signaling = null;
let pc = null;
let iceServers = [];
let selectedFile = null;
let channelOpen = false;
let finished = false;
let startTime = 0;
let lastPaint = 0;

// ---------- progress ----------

function resetSpeed() {
  startTime = 0;
  lastPaint = 0;
}

function onProgress(done, total) {
  const now = performance.now();
  if (!startTime) startTime = now;
  if (done < total && now - lastPaint < 100) return; // don't repaint on every chunk
  lastPaint = now;

  const seconds = Math.max((now - startTime) / 1000, 0.001);
  const percent = Math.round((done / total) * 100);
  ui.setProgress(done / total, `${percent}% (${ui.formatBytes(done / seconds)}/s)`);
}

// ---------- end states ----------

function fail(message) {
  finished = true;
  ui.setStatus(message, "error");
  ui.setLinkState("idle");
  ui.showReset();
  signaling?.close();
}

function finish(message) {
  finished = true;
  ui.setStatus(message, "success");
  ui.setLinkState("done");
  signaling?.close(); // the server is no longer needed once the file is across
}



function createPeer(role) {
  const peer = createPeerConnection(signaling, iceServers, (state) => {
    if (state === "failed" && !finished) {
      fail("Could not connect. This network blocks direct connections, and the relay (TURN) server could not be reached.");
    }
  });
  if (role === "receiver") {
    peer.ondatachannel = (event) => setupReceiverChannel(event.channel);
  }
  return peer;
}

async function markConnected() {
  channelOpen = true;
  ui.setLinkState("connected");
  try {
    const type = await getConnectionType(pc);
    if (type === "direct") ui.setRoute("Direct connection between the two devices.");
    if (type === "relay") ui.setRoute("Connected through a relay server.");
  } catch {
    // connection type is only informational
  }
}

function setupSenderChannel(channel) {
  channel.binaryType = "arraybuffer";

  channel.onopen = async () => {
    await markConnected();
    ui.setStatus(`Sending ${selectedFile.name}…`);
    resetSpeed();
    try {
      await sendFile(channel, selectedFile, onProgress);
      ui.setProgress(1, "100%");
      finish("File sent.");
    } catch (error) {
      fail(`Transfer failed: ${error.message}.`);
    }
  };

  channel.onclose = () => {
    if (!finished) fail("The connection closed before the file was sent.");
  };
}

function setupReceiverChannel(channel) {
  channel.binaryType = "arraybuffer";

  const receive = createReceiver({
    onMeta: (meta) => {
      resetSpeed();
      ui.setStatus(`Receiving ${meta.name} (${ui.formatBytes(meta.size)})…`);
    },
    onProgress,
    onComplete: (blob, meta, complete) => {
      if (!complete) {
        fail("The file arrived incomplete. Ask the sender to try again.");
        return;
      }
      const url = URL.createObjectURL(blob);
      ui.showDownload(url, meta.name, meta.size);
      ui.setProgress(1, "100%");
      finish("File received.");

      const link = document.getElementById("download-link");
      link.click(); // starts the download; the button stays in case the browser blocks it
    },
  });

  channel.onopen = markConnected;
  if (channel.readyState === "open") markConnected();
  channel.onmessage = (event) => receive(event.data);
  channel.onclose = () => {
    if (!finished) fail("The connection closed before the file arrived.");
  };
}



async function onSignal(message, role) {
  if (message.type === "peer-left") {
    if (!channelOpen && !finished) fail("The other person left before the connection was ready.");
    return;
  }

  if (message.type === "peer-joined") {
    // Sent to the first person in the room only: start the WebRTC offer.
    ui.setStatus("The other person joined. Connecting…");
    pc = createPeer(role);
    setupSenderChannel(pc.createDataChannel("file"));
    await makeOffer(pc, signaling);
    return;
  }

  if (!pc) pc = createPeer(role);
  await handleSignal(pc, signaling, message);
}

function onSignalingClose(event) {
  if (event.code === 4004) fail("Room not found. Check the code and try again.");
  else if (event.code === 4003) fail("This room already has two people in it.");
  else if (!finished && !channelOpen) fail("Lost the connection to the server.");
}

function connect(code, role) {
  signaling = openSignaling(code, {
    onMessage: (message) => onSignal(message, role).catch((error) => fail(error.message)),
    onClose: onSignalingClose,
  });
}



async function startSending() {
  if (!selectedFile) {
    ui.setStatus("Choose a file to send first.", "error");
    return;
  }
  ui.lockPanels();
  ui.setLinkState("waiting");
  try {
    iceServers = await loadIceServers();
    const code = await createRoom();
    ui.showCode(code);
    ui.setStatus("Room created. Share the code and wait for the other person to join.");
    connect(code, "sender");
  } catch (error) {
    fail(error.message);
  }
}

async function startReceiving() {
  const code = ui.getJoinCode();
  if (code.length !== 6) {
    ui.setStatus("Enter the 6-character room code.", "error");
    return;
  }
  ui.lockPanels();
  ui.setLinkState("waiting");
  ui.setStatus("Joining room…");
  iceServers = await loadIceServers();
  connect(code, "receiver");
}

document.getElementById("file-input").addEventListener("change", (event) => {
  selectedFile = event.target.files[0] || null;
  ui.showFile(selectedFile);
});
document.getElementById("send-btn").addEventListener("click", startSending);
document.getElementById("join-btn").addEventListener("click", startReceiving);
document.getElementById("join-code").addEventListener("keydown", (event) => {
  if (event.key === "Enter") startReceiving();
});
document.getElementById("copy-btn").addEventListener("click", async (event) => {
  const code = document.getElementById("code").textContent;
  try {
    await navigator.clipboard.writeText(code);
    event.target.textContent = "Copied";
  } catch {
    event.target.textContent = "Copy failed";
  }
});
document.getElementById("reset-btn").addEventListener("click", () => location.reload());