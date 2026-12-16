export async function createRoom(){
    const response=await fetch("/rooms",{method:"POST"});
    if(response.status==429){
        throw new Error("Too many rooms created. Wait a minute and try again.")

    }if(!response.ok){
        throw new Error("Could not create a room. Check that the server is running.");
    }
    const data=await response.json()
    return data.code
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