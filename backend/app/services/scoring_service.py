"""Composite score calculation and risk band mapping."""

DIMENSION_WEIGHTS = {
    "cybersecurity": 0.20,
    "regulatory": 0.18,
    "operational": 0.15,
    "news_legal": 0.12,
    "financial_health": 0.12,
    "data_privacy": 0.08,
    "concentration": 0.07,
    "esg": 0.04,
    "fourth_party": 0.04,
}


def compute_composite_score(
    cybersecurity: int,
    regulatory: int,
    operational: int,
    news_legal: int,
    financial_health: int,
    data_privacy: int,
    concentration: int,
    esg: int,
    fourth_party: int,
) -> int:
    scores = {
        "cybersecurity": cybersecurity,
        "regulatory": regulatory,
        "operational": operational,
        "news_legal": news_legal,
        "financial_health": financial_health,
        "data_privacy": data_privacy,
        "concentration": concentration,
        "esg": esg,
        "fourth_party": fourth_party,
    }
    total = sum(scores[dim] * weight for dim, weight in DIMENSION_WEIGHTS.items())
    return int(round(total))


def dimension_scores_to_kwargs(dims: dict[str, int]) -> dict[str, int]:
    """Map frontend/camelCase dimension keys to compute_composite_score kwargs."""
    return {
        "cybersecurity": dims.get("cybersecurity", 50),
        "regulatory": dims.get("regulatory", 50),
        "operational": dims.get("operational", 50),
        "news_legal": dims.get("newsLegal", dims.get("news_legal", 50)),
        "financial_health": dims.get("financialHealth", dims.get("financial_health", 50)),
        "data_privacy": dims.get("dataPrivacy", dims.get("data_privacy", 50)),
        "concentration": dims.get("concentration", 50),
        "esg": dims.get("esg", 50),
        "fourth_party": dims.get("fourthParty", dims.get("fourth_party", 50)),
    }


def compute_risk_band(score: int) -> str:
    if score <= 24:
        return "critical"
    if score <= 49:
        return "high"
    if score <= 74:
        return "watch"
    return "stable"
