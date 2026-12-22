
export function createReceiver({ onMeta, onProgress, onComplete }) {
  let meta = null;
  let chunks = [];
  let received = 0;

  return function handleMessage(data) {
    if (typeof data === "string") {
      const message = JSON.parse(data);

      if (message.type === "meta") {
        meta = message;
        chunks = [];
        received = 0;
        onMeta(meta);
      } else if (message.type === "done" && meta) {
        const blob = new Blob(chunks, { type: meta.mime || "application/octet-stream" });
        const complete = received === meta.size;
        chunks = [];
        onComplete(blob, meta, complete);
      }
      return;
    }

    if (!meta) return;
    chunks.push(data);
    received += data.byteLength;
    onProgress(received, meta.size);
  };
}