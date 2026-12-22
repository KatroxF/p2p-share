from pydantic import BaseModel

class RoomCreated(BaseModel):
    code:str

class Health(BaseModel):
    status:str
    active_room:str

class IceServer(BaseModel):
    urls: list[str]
    username: str | None = None
    credential: str | None = None


class IceConfig(BaseModel):
    ice_servers: list[IceServer]