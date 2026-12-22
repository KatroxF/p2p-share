from fastapi import FastAPI,WebSocket,WebSocketDisconnect,Request
from app.schemas import schemas
from starlette.requests import HTTPConnection
from app.utils import room_manager
from app.utils.rate_limit import rate_limit
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from app.utils.turn import get_ice_servers
import asyncio
app=FastAPI()





FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"



def get_client_ip(conn:HTTPConnection)->str:
    x_forwarded_for=conn.headers.get("x-forwarded-for")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return conn.client.host

@app.get("/health",response_model=schemas.Health)
def health():
    return {"status":"ok",
            "active_room":room_manager.active_rooms()}

# @app.post("/rooms", response_model=schemas.RoomCreated)
# async def create_room(request: Request):
#     ip_client = get_client_ip(request)
#     await rate_limit(f"create_room:{ip_client}", limit=10, window=60)
#     code = room_manager.create_room()
#     return {"code": code}

@app.post("/rooms", response_model=schemas.RoomCreated)
async def create_room(request: Request):

    print("STEP 1: Endpoint reached")

    ip_client = get_client_ip(request)
    print("STEP 2: Client IP:", ip_client)

    await rate_limit(
        f"create_room:{ip_client}",
        limit=10,
        window=60
    )
    code = room_manager.create_room()
    

    return {"code": code}

@app.get("/turn-credentials", response_model=schemas.IceConfig, response_model_exclude_none=True)
async def turn_credentials(request: Request):
    ip_client = get_client_ip(request)
    await rate_limit(f"turn:{ip_client}", limit=20, window=60)
    return {"ice_servers": get_ice_servers()}

@app.websocket("/ws/{code}")
async def signaling(websocket:WebSocket,code:str):
    code=code.upper()
    await websocket.accept()
    result=await room_manager.join_room(code,websocket)
    if(result=="not_found"):
        await websocket.close(
            code=4004,
            reason="Room not found"
        )
        return
    if(result=="full"):
        await websocket.close(
            code=4003,
            reason="Room is full"
        )
        return
    peer_count=result
    if peer_count==room_manager.MAX_PEERS:
        await room_manager.notify_first_peer(code)
    
    try:
        while True:
            message=await websocket.receive_json()
            await room_manager.relay_message(code,websocket,message)
    except WebSocketDisconnect:
        pass
    finally:
        await room_manager.remove_peer(code,websocket)

# keep this as the LAST line of main.py
app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
