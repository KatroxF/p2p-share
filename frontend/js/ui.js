//no webrtc logic only ui here
const $ = (id) => document.getElementById(id);

export function formatBytes(bytes) {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[i]}`;
}

export function setStatus(text, kind = "info") {
  const el = $("status");
  el.textContent = text;
  el.dataset.kind = kind;
}

export function setRoute(text) {
  $("route").textContent = text;
}

// state: idle | waiting | connected | done
export function setLinkState(state) {
  $("wire").dataset.state = state;
}

export function setProgress(fraction, label) {
  const percent = Math.round(fraction * 100);
  $("fill").style.transform = `scaleX(${fraction})`;
  $("track").setAttribute("aria-valuenow", String(percent));
  $("progress-label").textContent = label;
}

export function showFile(file) {
  $("file-name").textContent = file ? `${file.name} (${formatBytes(file.size)})` : "No file chosen";
}

export function showCode(code) {
  $("code").textContent = code;
  $("code-box").hidden = false;
}

export function getJoinCode() {
  return $("join-code").value.trim().toUpperCase();
}

export function lockPanels() {
  for (const id of ["file-input", "send-btn", "join-code", "join-btn"]) {
    $(id).disabled = true;
  }
  document.querySelector('label[for="file-input"]').setAttribute("aria-disabled", "true");
  $("reset-btn").hidden = false;
}

export function showDownload(url, name, size) {
  const link = $("download-link");
  link.href = url;
  link.download = name;
  link.textContent = `Download ${name} (${formatBytes(size)})`;
  $("download").hidden = false;
}

export function showReset() {
  $("reset-btn").hidden = false;
}