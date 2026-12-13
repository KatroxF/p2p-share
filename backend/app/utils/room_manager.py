import random
import string
from fastapi import WebSocket
import secrets

CODE_LENGTH=6
MAXPEERS=2

rooms:dict[str,list[WebSocket]]={}

def generate_code()->str:
    alphabet=string.ascii_uppercase+string.digits
    while True:
        code="".join(secrets.choice(alphabet) for _ in range(CODE_LENGTH))
        if code not in rooms:
            return code

def create_room()->str:
    code=generate_code()
    rooms[code]=[]
    return code

def room_exists(code:str)->bool:
    return code in rooms

def room_is_full(code:str)->bool:
    return len(rooms[code])>=MAXPEERS

def active_rooms() -> int:
    return len(rooms)

def add_peer(code:str,websocket:WebSocket)->int:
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