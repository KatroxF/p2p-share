from pydantic import BaseModel

class RoomCreated(BaseModel):
    code:str

class Health(BaseModel):
    status:str
    active_room:str