from pydantic import BaseModel


class AutomationRequest(BaseModel):
    command: str
