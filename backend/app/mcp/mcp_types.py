"""Secure MCP Gateway — data models.

A controlled gateway between Bloomii's hardware-intelligence agents and external
MCP servers. Default DENY: no tool runs unless the server is enabled, the tool
is allow-listed, its scope + arguments pass policy, approval is granted where
required, and timeout/rate limits pass. Tool outputs are treated as UNTRUSTED
(possible prompt injection) and are sanitized + summarized before reaching an LLM.
Hardware engineering scope only.
"""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4

from pydantic import BaseModel, Field


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def gen_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:12]}"


# --------------------------------------------------------------------- enums --
class ServerType(str, Enum):
    AZURE = "azure"
    GITHUB = "github"
    FILESYSTEM = "filesystem"
    GIT = "git"
    FETCH = "fetch"
    POSTGRES = "postgres"
    BROWSER = "browser"
    KICAD = "kicad"
    CUSTOM_BLOOMII = "custom_bloomii"
    OTHER = "other"


class Transport(str, Enum):
    STDIO = "stdio"
    HTTP = "http"
    SSE = "sse"
    WEBSOCKET = "websocket"


class DefaultPermission(str, Enum):
    DISABLED = "disabled"
    READ_ONLY = "read_only"
    REQUEST_APPROVAL = "request_approval"
    ALLOWED = "allowed"


class ToolPermission(str, Enum):
    DISABLED = "disabled"
    READ_ONLY = "read_only"
    REQUIRES_APPROVAL = "requires_approval"
    ALLOWED = "allowed"


class RequestedBy(str, Enum):
    USER = "user"
    AGENT = "agent"
    SYSTEM = "system"


class ApprovalStatus(str, Enum):
    NOT_REQUIRED = "not_required"
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class InvocationStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    BLOCKED_BY_POLICY = "blocked_by_policy"
    TIMED_OUT = "timed_out"


class RiskLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class AuditLevel(str, Enum):
    MINIMAL = "minimal"
    FULL = "full"


# -------------------------------------------------------------------- models --
class RateLimit(BaseModel):
    maxPerMinute: int = 20


class McpServerConfig(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("srv"))
    name: str
    serverType: ServerType = ServerType.OTHER
    transport: Transport = Transport.STDIO
    command: str = ""
    args: list[str] = Field(default_factory=list)
    endpoint: str = ""
    enabled: bool = False
    defaultPermission: DefaultPermission = DefaultPermission.DISABLED
    allowedTools: list[str] = Field(default_factory=list)
    blockedTools: list[str] = Field(default_factory=list)
    # Names/references of secrets in Key Vault — NEVER the secret values.
    environmentSecretsRefs: list[str] = Field(default_factory=list)
    # Fetch server: allow-listed domains. Filesystem: allowed roots.
    allowedDomains: list[str] = Field(default_factory=list)
    allowedRoots: list[str] = Field(default_factory=list)
    timeoutMs: int = 15000
    rateLimit: RateLimit = Field(default_factory=RateLimit)
    community: bool = False  # true = public/community server needing review
    notes: str = ""
    createdAt: str = Field(default_factory=now_iso)


class McpToolDescriptor(BaseModel):
    name: str
    description: str = ""
    readOnly: bool = True
    writeOperation: bool = False
    category: str = "read"


class McpToolPolicy(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("pol"))
    serverId: str
    toolName: str
    permission: ToolPermission = ToolPermission.DISABLED
    allowedScopes: list[str] = Field(default_factory=list)
    blockedArguments: list[str] = Field(default_factory=list)
    maxResultSize: int = 8000
    requiresUserConfirmation: bool = True
    auditLevel: AuditLevel = AuditLevel.FULL
    notes: str = ""


class McpInvocation(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("inv"))
    projectId: str
    serverId: str
    serverName: str = ""
    toolName: str
    arguments: dict = Field(default_factory=dict)
    reason: str = ""
    requestedBy: RequestedBy = RequestedBy.USER
    approvalStatus: ApprovalStatus = ApprovalStatus.NOT_REQUIRED
    status: InvocationStatus = InvocationStatus.QUEUED
    riskLevel: RiskLevel = RiskLevel.LOW
    resultSummary: str = ""
    fullResultRef: str = ""
    policyReason: str = ""
    auditEventId: str = ""
    createdAt: str = Field(default_factory=now_iso)
    updatedAt: str = Field(default_factory=now_iso)


class McpAuditEvent(BaseModel):
    id: str = Field(default_factory=lambda: gen_id("maud"))
    timestamp: str = Field(default_factory=now_iso)
    userId: str = ""
    projectId: str = ""
    serverId: str = ""
    serverName: str = ""
    toolName: str = ""
    argumentsHash: str = ""
    requestedBy: RequestedBy = RequestedBy.USER
    approvalStatus: ApprovalStatus = ApprovalStatus.NOT_REQUIRED
    status: InvocationStatus = InvocationStatus.QUEUED
    resultSize: int = 0
    riskLevel: RiskLevel = RiskLevel.LOW
    notes: str = ""


class ServerStatus(BaseModel):
    serverId: str
    connected: bool = False
    reachable: bool = False
    toolCount: int = 0
    detail: str = ""


# --------------------------------------------------------- request / response -
class InvokeRequest(BaseModel):
    projectId: str
    serverId: str
    toolName: str
    arguments: dict = Field(default_factory=dict)
    reason: str = ""
    requestedBy: RequestedBy = RequestedBy.USER
    # Read-only project snapshot used by the custom Bloomii server tools.
    projectContext: dict = Field(default_factory=dict)


class ServerCreateRequest(BaseModel):
    name: str
    serverType: ServerType = ServerType.OTHER
    transport: Transport = Transport.STDIO
    command: str = ""
    args: list[str] = Field(default_factory=list)
    endpoint: str = ""
    notes: str = ""


class ServerPatchRequest(BaseModel):
    enabled: bool | None = None
    defaultPermission: DefaultPermission | None = None
    allowedTools: list[str] | None = None
    blockedTools: list[str] | None = None
    allowedDomains: list[str] | None = None
    allowedRoots: list[str] | None = None
    timeoutMs: int | None = None
    notes: str | None = None


class PolicyPatchRequest(BaseModel):
    permission: ToolPermission | None = None
    allowedScopes: list[str] | None = None
    blockedArguments: list[str] | None = None
    maxResultSize: int | None = None
    requiresUserConfirmation: bool | None = None
    auditLevel: AuditLevel | None = None
    notes: str | None = None


class ApprovalRequest(BaseModel):
    note: str = ""


SERVER_TYPE_LABELS: dict[ServerType, str] = {
    ServerType.AZURE: "Azure MCP Server",
    ServerType.GITHUB: "GitHub MCP Server",
    ServerType.FILESYSTEM: "Filesystem MCP Server",
    ServerType.GIT: "Git MCP Server",
    ServerType.FETCH: "Fetch/Web MCP Server",
    ServerType.POSTGRES: "PostgreSQL MCP Server",
    ServerType.BROWSER: "Browser/Playwright MCP Server",
    ServerType.KICAD: "KiCad/EDA MCP Server",
    ServerType.CUSTOM_BLOOMII: "Custom Bloomii Hardware MCP Server",
    ServerType.OTHER: "Other MCP Server",
}
