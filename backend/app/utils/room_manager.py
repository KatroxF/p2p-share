import secrets
import string

from fastapi import WebSocket
import asyncio

CODE_LENGTH=6
MAX_PEERS=2

#asyncio.Lock() prevents multiple asynchronous tasks (coroutines) from accessing a critical section of code simultaneously.

rooms:dict[str,list[WebSocket]]={}
room_lock=asyncio.Lock()


def generate_code()->str:
    alphabet=string.ascii_uppercase+string.digits
    while True:
        code="".join(secrets.choice(alphabet) for _ in range(CODE_LENGTH))
        if code not in rooms:
            return code

async def create_room()->str:
    async with room_lock:
        code = generate_code()
        rooms[code] = []
        return code
        

    



def active_rooms() -> int:
    return len(rooms)

async def join_room(code:str,websocket:WebSocket):
    async with room_lock:
        if code not in rooms:
            return "not_found"
        if len(rooms[code])>=MAX_PEERS:
            return "full"
        rooms[code].append(websocket)
        return len(rooms[code])



async def notify_first_peer(code:str):
    await rooms[code][0].send_json({
        "type":"peer-joined"
    })
async def relay_message(code: str, sender: WebSocket, message: dict):
    for peer in list(rooms.get(code, [])):
        if peer is not sender: #Prevents sending the message back to the person who originally sent it.
            try:
                await peer.send_json(message)
            except Exception:
                pass

            
        

async def remove_peer(code: str, websocket: WebSocket):
    peers = rooms.get(code)

    if peers is None:
        return

    if websocket in peers:
        peers.remove(websocket)
    for peer in list(peers):
        try:
            await peer.send_json({
                "type":"peer_left"
            })
        except Exception:
            pass
    if not peers:
        rooms.pop(code,None)