from fastapi import FastAPI,WebSocket,WebSocketDisconnect,Request
from app.schemas import schemas
from starlette.requests import HTTPConnection
from app.utils import room_manager
app=FastAPI()

def get_client_ip(conn:HTTPConnection)->str:
    x_forwarded_for=conn.header.get("x-forwarded-for")
    if x_forwarded_for:
        return x_forwarded_for.split(","),[0].strip()
    return conn.client.host

@app.get("/health",response_model=schemas.Health)
def health():
    return {"status":"ok",
            "active_room":room_manager.active_rooms()}

@app.post("/rooms",response_model=schemas.RoomCreated)
async def create_room(request:Request):
    ip_client=get_client_ip(request)
    await rate_limit
    code=room_manager.create_room
    return {"code":code}

@app.websocket("/ws/{code}")
async def signaling(websocket:WebSocket,code:str):
    code=code.upper()
    await websocket.accept()
    if not room_manager.room_exists(code):
        await websocket.close(code=404,reason="Room not found")
        return
    if room_manager.room_is_full(code):
        await websocket.close(code=4003,reason="Room is full")
        return
    peer_count = room_manager.add_peer(code, websocket)
    if peer_count == room_manager.MAX_PEERS:
        await room_manager.notify_first_peer(code)
    try:
        while True:
            message=await websocket.receive_json()
            await room_manager.relay_message(code,websocket,message)
    except WebSocketDisconnect:
        pass
    finally:
        await room_manager.remove_peer(code,websocket)


