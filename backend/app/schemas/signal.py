from datetime import datetime

from pydantic import BaseModel


class SignalResponse(BaseModel):
    id: str
    vendorId: str | None
    source: str
    sourceUrl: str | None
    rawText: str | None
    parsedDimension: str | None
    parsedSeverity: int | None
    parsedSummary: str | None
    signalType: str | None
    regulatoryFlag: str | None
    confidence: float | None
    isProcessed: bool
    createdAt: datetime
