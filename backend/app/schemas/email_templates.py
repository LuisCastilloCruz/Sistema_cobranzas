from typing import Optional, Literal
from pydantic import BaseModel, Field


class EmailTemplateOut(BaseModel):
    id: int
    userId: int
    enabled: bool

    sendHour: int
    sendMinute: int

    soonDays: int
    sendOverdue: bool
    overdueRepeatDays: int
    soonRepeatDays: int

    subjectSoon: str
    subjectOverdue: str
    bodyTextSoon: str
    bodyTextOverdue: str
    bodyHtmlSoon: Optional[str] = None
    bodyHtmlOverdue: Optional[str] = None
    companyName: str

    # CC/BCC (se guardan como string en DB)
    ccEmails: Optional[str] = None
    bccEmails: Optional[str] = None

    class Config:
        from_attributes = True


class EmailTemplateUpdate(BaseModel):
    enabled: Optional[bool] = None

    sendHour: Optional[int] = Field(default=None, ge=0, le=23)
    sendMinute: Optional[int] = Field(default=None, ge=0, le=59)

    soonDays: Optional[int] = Field(default=None, ge=1, le=60)
    sendOverdue: Optional[bool] = None
    overdueRepeatDays: Optional[int] = Field(default=None, ge=1, le=60)
    soonRepeatDays: Optional[int] = Field(default=None, ge=1, le=60)

    subjectSoon: Optional[str] = None
    subjectOverdue: Optional[str] = None
    bodyTextSoon: Optional[str] = None
    bodyTextOverdue: Optional[str] = None
    bodyHtmlSoon: Optional[str] = None
    bodyHtmlOverdue: Optional[str] = None
    companyName: Optional[str] = None

    # CC/BCC
    ccEmails: Optional[str] = None
    bccEmails: Optional[str] = None


class PreviewRequest(BaseModel):
    accountReceivableId: int
    notifType: Literal["SOON", "OVERDUE"]