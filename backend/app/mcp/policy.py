"""MCP policy gate.

Arbitrary MCP tool execution is NOT allowed. Every invocation must pass a
policy check: the tool must be registered, MCP must be enabled, write tools are
blocked unless explicitly allowed, and approval-required tools are denied unless
an approval token is present. All decisions are audited by the caller.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..config import get_settings
from ..models import McpTool


@dataclass
class PolicyDecision:
    allowed: bool
    reason: str


def evaluate_policy(tool: McpTool | None, args: dict) -> PolicyDecision:
    settings = get_settings()

    if not settings.mcp_enabled:
        return PolicyDecision(False, "MCP is disabled by configuration.")
    if tool is None:
        return PolicyDecision(False, "Unknown tool — not in the allow-list registry.")

    if tool.policyGate == "write" and not settings.mcp_allow_write_tools:
        return PolicyDecision(False, f"Write tool '{tool.name}' blocked (MCP_ALLOW_WRITE_TOOLS is false).")

    if tool.requiresApproval and not args.get("_approvalToken"):
        return PolicyDecision(False, f"Tool '{tool.name}' requires an approval token.")

    return PolicyDecision(True, "Allowed by policy.")
