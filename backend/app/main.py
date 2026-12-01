from fastapi import FastAPI,WebSocket,WebSocketDisconnect
from app.Schemas import schemas
from starlette.requests import HTTPConnection
app=FastAPI()

def get_client_ip(conn:HTTPConnection)->str:
    x_forwarded_for=conn.header.get("x-forwarded-for")
    if x_forwarded_for:
        return x_forwarded_for.split(","),[0].strip()
    return conn.client.host


