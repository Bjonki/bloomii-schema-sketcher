"""MCP gateway policy engine — DEFAULT DENY.

A tool is callable only when: the server is enabled, the tool is allow-listed
(and not block-listed), the per-tool policy permits it, arguments pass the block
list + domain/path sandbox checks, and approval is granted where required.
Write / admin / external-fetch operations are high-risk and require approval.
"""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import urlparse

from .mcp_types import (
    McpServerConfig,
    McpToolDescriptor,
    McpToolPolicy,
    RiskLevel,
    ServerType,
    ToolPermission,
)

_SECRET_HINTS = ("secret", "password", "token", "apikey", "api_key", "connectionstring", "connection_string", ".env", "credential", "private_key")


@dataclass
class GatewayDecision:
    allowed: bool
    needs_approval: bool
    reason: str
    riskLevel: RiskLevel


def assess_risk(server: McpServerConfig, tool: McpToolDescriptor) -> RiskLevel:
    if tool.category == "admin":
        return RiskLevel.CRITICAL
    if tool.writeOperation:
        return RiskLevel.HIGH
    if server.serverType in (ServerType.FETCH, ServerType.BROWSER, ServerType.FILESYSTEM):
        return RiskLevel.MEDIUM
    return RiskLevel.LOW


def _blocked_arg_hit(arguments: dict, blocked: list[str]) -> str | None:
    flat = " ".join(f"{k}={v}" for k, v in arguments.items()).lower()
    for b in blocked:
        if b.lower() in flat:
            return b
    # Never allow obviously secret-bearing arguments to leave the gateway.
    for hint in _SECRET_HINTS:
        for k in arguments.keys():
            if hint in str(k).lower():
                return f"secret-like argument '{k}'"
    return None


def _fetch_allowed(server: McpServerConfig, arguments: dict) -> str | None:
    url = str(arguments.get("url", ""))
    if not url:
        return "no url provided"
    host = (urlparse(url).hostname or "").lower()
    if not host:
        return "invalid url"
    if not any(host == d or host.endswith("." + d) for d in server.allowedDomains):
        return f"domain '{host}' not in allow-list"
    return None


def _fs_allowed(server: McpServerConfig, arguments: dict) -> str | None:
    path = str(arguments.get("path", "")).replace("\\", "/")
    low = path.lower()
    if any(hint in low for hint in (".env", "id_rsa", "secret", "/.ssh", "/etc/", "credential")):
        return "path targets a sensitive/secret file"
    if path.startswith("~") or path.startswith("/home") or path.startswith("/Users") or ".." in path:
        return "path escapes the project sandbox"
    if server.allowedRoots and not any(path.startswith(r.replace("\\", "/")) or r == "./" for r in server.allowedRoots):
        return "path outside allowed roots"
    return None


def evaluate_gateway_policy(
    server: McpServerConfig,
    policy: McpToolPolicy | None,
    tool: McpToolDescriptor | None,
    arguments: dict,
    already_approved: bool,
) -> GatewayDecision:
    risk = assess_risk(server, tool) if tool else RiskLevel.MEDIUM

    if tool is None:
        return GatewayDecision(False, False, "Unknown tool — not in the server's discovered tool list.", risk)
    if not server.enabled:
        return GatewayDecision(False, False, "Server is disabled.", risk)
    if tool.name in server.blockedTools:
        return GatewayDecision(False, False, f"Tool '{tool.name}' is block-listed on this server.", risk)
    if server.allowedTools and tool.name not in server.allowedTools:
        return GatewayDecision(False, False, f"Tool '{tool.name}' is not in the server allow-list.", risk)
    if policy is None or policy.permission == ToolPermission.DISABLED:
        return GatewayDecision(False, False, "Tool is disabled by policy (default deny).", risk)

    hit = _blocked_arg_hit(arguments, policy.blockedArguments)
    if hit:
        return GatewayDecision(False, False, f"Blocked argument: {hit}.", risk)

    if server.serverType == ServerType.FETCH:
        reason = _fetch_allowed(server, arguments)
        if reason:
            return GatewayDecision(False, False, f"Fetch blocked: {reason}.", risk)
    if server.serverType == ServerType.FILESYSTEM:
        reason = _fs_allowed(server, arguments)
        if reason:
            return GatewayDecision(False, False, f"Filesystem blocked: {reason}.", risk)

    # read_only policy forbids write/admin tools outright.
    if policy.permission == ToolPermission.READ_ONLY and tool.writeOperation:
        return GatewayDecision(False, False, "Read-only policy — write operation not allowed.", risk)

    needs_approval = (
        policy.permission == ToolPermission.REQUIRES_APPROVAL
        or policy.requiresUserConfirmation
        or tool.writeOperation
    )
    if needs_approval and not already_approved:
        return GatewayDecision(True, True, "Approval required before execution.", risk)

    return GatewayDecision(True, False, "Allowed by policy.", risk)
