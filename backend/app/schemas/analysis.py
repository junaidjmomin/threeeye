from datetime import datetime

from pydantic import BaseModel, Field


class ScrapedSignalSummary(BaseModel):
    source: str
    summary: str
    url: str | None = None
    severity: int
    signalType: str
    publishedAt: str | None = None


class IndicatorResult(BaseModel):
    id: str
    label: str
    dimension: str
    sources: list[str]
    signalsFound: int
    score: int = Field(description="0–100, lower = worse risk")
    scrapedSignals: list[ScrapedSignalSummary] = Field(default_factory=list)


class VendorAnalysisResponse(BaseModel):
    vendorId: str
    vendorName: str
    analyzedAt: datetime
    indicators: list[IndicatorResult]
    previousCompositeScore: int
    compositeScore: int
    riskBand: str
