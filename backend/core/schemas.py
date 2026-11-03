from pydantic import BaseModel, Field
from typing import List, Literal, Optional

class ArchNode(BaseModel):
    id: str
    label: str
    node_type: Literal["gateway", "service", "database", "cache", "queue", "ml_model"]
    x: float = Field(..., description="Normalized X coordinate (0.0 to 1.0) from SAM 3.1 bbox")
    y: float = Field(..., description="Normalized Y coordinate (0.0 to 1.0) from SAM 3.1 bbox")
    capacity_rps: int = Field(default=5000)
    base_latency_ms: float = Field(default=12.0)
    status: Literal["healthy", "degraded", "down"] = "healthy"
    icon_url: Optional[str] = None

class ArchEdge(BaseModel):
    id: str
    source: str
    target: str
    traffic_split: float = Field(default=1.0, ge=0.0, le=1.0)

class StageMutation(BaseModel):
    reasoning_trace: str
    incoming_rps: int
    focus_node_id: Optional[str] = None
    nodes: List[ArchNode]
    edges: List[ArchEdge]
    generated_code: Optional[str] = None
    verification_passed: bool = True
    provenance_badges: List[str] = []
