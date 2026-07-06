"""MCP server registry + tool discovery.

Holds the allow-listed MCP servers, their per-tool policies, and invocations.
Ships with secure defaults: Azure + GitHub + Custom Bloomii enabled (read-only /
approval for writes); Filesystem, Fetch, Git, PostgreSQL, Browser, KiCad
disabled by default. Community/public servers are flagged for review.
"""

from __future__ import annotations

import threading
import time

from .custom_bloomii_mcp_server import BLOOMII_TOOLS
from .mcp_types import (
    AuditLevel,
    DefaultPermission,
    McpInvocation,
    McpServerConfig,
    McpToolDescriptor,
    McpToolPolicy,
    ServerType,
    ToolPermission,
    Transport,
    gen_id,
)


def _t(name: str, desc: str, *, write: bool = False, category: str = "read") -> McpToolDescriptor:
    return McpToolDescriptor(name=name, description=desc, readOnly=not write, writeOperation=write, category=category)


# Static tool catalog per server type (discovered on connect in a real client).
SERVER_TOOLS: dict[ServerType, list[McpToolDescriptor]] = {
    ServerType.AZURE: [
        _t("list_resources", "List Azure resources in scope."),
        _t("get_app_service_status", "App Service / Container App status."),
        _t("get_function_jobs", "Function App job status."),
        _t("get_search_indexes", "Inspect AI Search indexes."),
        _t("get_storage_containers", "Inspect Storage containers."),
        _t("get_logs_metrics", "Inspect logs / metrics."),
        _t("delete_resource", "Delete a resource.", write=True, category="admin"),
        _t("rotate_secrets", "Rotate secrets.", write=True, category="admin"),
        _t("modify_network", "Modify networking.", write=True, category="admin"),
        _t("deploy_infrastructure", "Deploy infrastructure.", write=True, category="admin"),
        _t("scale_resources", "Scale resources.", write=True, category="admin"),
    ],
    ServerType.GITHUB: [
        _t("read_repo_file", "Read a repository file."),
        _t("list_issues", "List issues."),
        _t("list_prs", "List pull requests."),
        _t("get_pr_diff", "Get a PR diff."),
        _t("create_issue", "Create an issue from a blocker.", write=True, category="write"),
        _t("comment_pr", "Comment on a PR.", write=True, category="write"),
    ],
    ServerType.FILESYSTEM: [
        _t("read_file", "Read a sandboxed project file."),
        _t("list_directory", "List a sandboxed directory."),
    ],
    ServerType.GIT: [
        _t("git_log", "Local repo history."),
        _t("git_diff", "Local repo diffs."),
        _t("git_blame", "Local repo blame."),
    ],
    ServerType.FETCH: [
        _t("fetch_url", "Fetch an allow-listed technical URL."),
    ],
    ServerType.POSTGRES: [
        _t("run_query", "Read-only SQL query over the project DB."),
        _t("execute_write", "Write to the DB.", write=True, category="write"),
    ],
    ServerType.BROWSER: [
        _t("navigate", "Navigate the internal app.", write=True, category="write"),
        _t("screenshot", "Capture a screenshot."),
    ],
    ServerType.KICAD: [
        _t("validate_schematic", "Validate a KiCad/SKiDL schematic."),
        _t("inspect_artifact", "Inspect an EDA artifact."),
    ],
    ServerType.CUSTOM_BLOOMII: BLOOMII_TOOLS,
    ServerType.OTHER: [],
}


def discover_tools(server: McpServerConfig) -> list[McpToolDescriptor]:
    return SERVER_TOOLS.get(server.serverType, [])


def _default_policy(server: McpServerConfig, tool: McpToolDescriptor) -> McpToolPolicy:
    # Default DENY unless the server permits reads; writes always need approval.
    if not server.enabled or server.defaultPermission == DefaultPermission.DISABLED:
        perm = ToolPermission.DISABLED
    elif tool.writeOperation:
        perm = ToolPermission.REQUIRES_APPROVAL
    elif server.defaultPermission == DefaultPermission.ALLOWED:
        perm = ToolPermission.ALLOWED
    elif server.defaultPermission == DefaultPermission.REQUEST_APPROVAL:
        perm = ToolPermission.REQUIRES_APPROVAL
    else:  # read_only
        perm = ToolPermission.READ_ONLY
    return McpToolPolicy(
        serverId=server.id,
        toolName=tool.name,
        permission=perm,
        requiresUserConfirmation=tool.writeOperation or server.defaultPermission == DefaultPermission.REQUEST_APPROVAL,
        auditLevel=AuditLevel.FULL,
    )


def _default_servers() -> list[McpServerConfig]:
    return [
        McpServerConfig(
            id="srv_azure", name="Azure MCP Server", serverType=ServerType.AZURE, transport=Transport.STDIO,
            command="npx", args=["-y", "@azure/mcp@latest", "server", "start"],
            enabled=True, defaultPermission=DefaultPermission.READ_ONLY,
            blockedTools=["delete_resource", "rotate_secrets", "modify_network", "deploy_infrastructure", "scale_resources"],
            notes="Official Microsoft Azure MCP server. Read-only by default; admin actions blocked.",
        ),
        McpServerConfig(
            id="srv_github", name="GitHub MCP Server", serverType=ServerType.GITHUB, transport=Transport.HTTP,
            endpoint="https://api.githubcopilot.com/mcp/", enabled=True, defaultPermission=DefaultPermission.READ_ONLY,
            environmentSecretsRefs=["github-mcp-pat"], notes="Read-only; issue/PR writes require approval.",
        ),
        McpServerConfig(
            id="srv_bloomii", name="Custom Bloomii Hardware MCP Server", serverType=ServerType.CUSTOM_BLOOMII,
            transport=Transport.HTTP, enabled=True, defaultPermission=DefaultPermission.READ_ONLY,
            notes="Exposes hardware-only project context. create_proposed_action is proposal-only.",
        ),
        McpServerConfig(id="srv_fs", name="Filesystem MCP Server", serverType=ServerType.FILESYSTEM, command="npx", args=["-y", "@modelcontextprotocol/server-filesystem"], enabled=False, defaultPermission=DefaultPermission.DISABLED, allowedRoots=["./"], community=True, notes="Local dev only; sandbox to the project workspace. Disabled by default."),
        McpServerConfig(id="srv_git", name="Git MCP Server", serverType=ServerType.GIT, command="npx", args=["-y", "@modelcontextprotocol/server-git"], enabled=False, defaultPermission=DefaultPermission.DISABLED, community=True, notes="Local repo history/diffs. Disabled by default."),
        McpServerConfig(id="srv_fetch", name="Fetch/Web MCP Server", serverType=ServerType.FETCH, command="npx", args=["-y", "@modelcontextprotocol/server-fetch"], enabled=False, defaultPermission=DefaultPermission.DISABLED, allowedDomains=["learn.microsoft.com", "docs.kicad.org", "github.com"], community=True, notes="Controlled technical-doc fetch. Domain allow-list required. Disabled by default."),
        McpServerConfig(id="srv_pg", name="PostgreSQL MCP Server", serverType=ServerType.POSTGRES, command="npx", args=["-y", "@modelcontextprotocol/server-postgres"], enabled=False, defaultPermission=DefaultPermission.DISABLED, environmentSecretsRefs=["database-url"], blockedTools=["execute_write"], community=True, notes="Read-only project DB queries. Writes blocked. Disabled by default."),
        McpServerConfig(id="srv_browser", name="Browser/Playwright MCP Server", serverType=ServerType.BROWSER, command="npx", args=["-y", "@playwright/mcp@latest"], enabled=False, defaultPermission=DefaultPermission.DISABLED, community=True, notes="Internal app testing only. Disabled by default."),
        McpServerConfig(id="srv_kicad", name="KiCad/EDA MCP Server", serverType=ServerType.KICAD, enabled=False, defaultPermission=DefaultPermission.DISABLED, notes="Future custom EDA validation server. Disabled by default."),
    ]


class McpGatewayRegistry:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._servers: dict[str, McpServerConfig] = {}
        self._policies: dict[tuple[str, str], McpToolPolicy] = {}
        self._invocations: dict[str, McpInvocation] = {}
        self._pending_context: dict[str, dict] = {}
        self._rate: dict[str, list[float]] = {}
        for s in _default_servers():
            self._servers[s.id] = s
            for tool in discover_tools(s):
                self._policies[(s.id, tool.name)] = _default_policy(s, tool)

    # --- servers -----------------------------------------------------------
    def list_servers(self) -> list[McpServerConfig]:
        with self._lock:
            return list(self._servers.values())

    def get_server(self, server_id: str) -> McpServerConfig | None:
        with self._lock:
            return self._servers.get(server_id)

    def add_server(self, server: McpServerConfig) -> McpServerConfig:
        with self._lock:
            self._servers[server.id] = server
            for tool in discover_tools(server):
                self._policies.setdefault((server.id, tool.name), _default_policy(server, tool))
            return server

    def update_server(self, server: McpServerConfig, reseed_policies: bool) -> McpServerConfig:
        with self._lock:
            self._servers[server.id] = server
            if reseed_policies:
                for tool in discover_tools(server):
                    self._policies[(server.id, tool.name)] = _default_policy(server, tool)
            return server

    # --- policies ----------------------------------------------------------
    def get_policy(self, server_id: str, tool_name: str) -> McpToolPolicy | None:
        with self._lock:
            pol = self._policies.get((server_id, tool_name))
            if pol is None:
                server = self._servers.get(server_id)
                tool = next((t for t in discover_tools(server) if t.name == tool_name), None) if server else None
                if server and tool:
                    pol = _default_policy(server, tool)
                    self._policies[(server_id, tool_name)] = pol
            return pol

    def get_policy_by_id(self, policy_id: str) -> McpToolPolicy | None:
        with self._lock:
            for pol in self._policies.values():
                if pol.id == policy_id:
                    return pol
            return None

    def list_policies(self, server_id: str | None = None) -> list[McpToolPolicy]:
        with self._lock:
            pols = list(self._policies.values())
        return [p for p in pols if server_id is None or p.serverId == server_id]

    def set_policy(self, policy: McpToolPolicy) -> McpToolPolicy:
        with self._lock:
            self._policies[(policy.serverId, policy.toolName)] = policy
            return policy

    # --- invocations -------------------------------------------------------
    def add_invocation(self, inv: McpInvocation) -> McpInvocation:
        with self._lock:
            self._invocations[inv.id] = inv
            return inv

    def get_invocation(self, inv_id: str) -> McpInvocation | None:
        with self._lock:
            return self._invocations.get(inv_id)

    def list_invocations(self, project_id: str | None = None) -> list[McpInvocation]:
        with self._lock:
            invs = list(self._invocations.values())
        return [i for i in invs if project_id is None or i.projectId == project_id]

    def set_pending_context(self, inv_id: str, context: dict) -> None:
        with self._lock:
            self._pending_context[inv_id] = context

    def get_pending_context(self, inv_id: str) -> dict:
        with self._lock:
            return self._pending_context.get(inv_id, {})

    # --- rate limiting -----------------------------------------------------
    def check_rate_limit(self, server: McpServerConfig) -> bool:
        with self._lock:
            now = time.time()
            window = [t for t in self._rate.get(server.id, []) if now - t < 60]
            if len(window) >= server.rateLimit.maxPerMinute:
                self._rate[server.id] = window
                return False
            window.append(now)
            self._rate[server.id] = window
            return True


_registry: McpGatewayRegistry | None = None


def get_gateway_registry() -> McpGatewayRegistry:
    global _registry
    if _registry is None:
        _registry = McpGatewayRegistry()
    return _registry


def new_policy_id() -> str:
    return gen_id("pol")
