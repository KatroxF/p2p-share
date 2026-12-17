const CHUNK_SIZE = 16 * 1024;        // size of each message on the data channel
const BLOCK_SIZE = 1024 * 1024;      // how much of the file we read from disk at once
const BUFFER_HIGH = 1024 * 1024;     // pause sending above this
const BUFFER_LOW = 256 * 1024;       // resume sending below this

export async function sendFile(channel, file, onProgress) {
  channel.bufferedAmountLowThreshold = BUFFER_LOW;

  // 1. Tell the receiver what is coming.
  channel.send(JSON.stringify({ type: "meta", name: file.name, size: file.size, mime: file.type }));

  // 2. Send the file in small chunks, pausing when the channel buffer is full.
  let offset = 0;
  while (offset < file.size) {
    const block = await file.slice(offset, offset + BLOCK_SIZE).arrayBuffer();

    for (let i = 0; i < block.byteLength; i += CHUNK_SIZE) {
      if (channel.bufferedAmount > BUFFER_HIGH) {
        await waitForDrain(channel);
      }
      const length = Math.min(CHUNK_SIZE, block.byteLength - i);
      channel.send(new Uint8Array(block, i, length));
    }

    offset += block.byteLength;
    onProgress(offset, file.size);
  }

  // 3. Wait until everything has actually left the buffer, then tell the receiver we are done.
  channel.bufferedAmountLowThreshold = 0;
  if (channel.bufferedAmount > 0) {
    await waitForDrain(channel);
  }
  channel.send(JSON.stringify({ type: "done" }));
}

function waitForDrain(channel) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      channel.removeEventListener("bufferedamountlow", onLow);
      channel.removeEventListener("close", onClose);
    };
    const onLow = () => { cleanup(); resolve(); };
    const onClose = () => { cleanup(); reject(new Error("The connection closed")); };
    channel.addEventListener("bufferedamountlow", onLow);
    channel.addEventListener("close", onClose);
  });
}