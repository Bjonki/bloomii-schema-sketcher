"""MCP routes: list + policy-gated invoke."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..auth import Principal, get_principal
from ..mcp import invoke_tool, list_tools
from ..models import McpInvokeRequest, McpInvokeResult, McpTool
from ..services import get_audit_service, get_project_service

router = APIRouter()


@router.post("/mcp/tools/list", response_model=list[McpTool])
def mcp_list() -> list[McpTool]:
    return list_tools()


@router.post("/mcp/tools/invoke", response_model=McpInvokeResult)
def mcp_invoke(req: McpInvokeRequest, principal: Principal = Depends(get_principal)) -> McpInvokeResult:
    project = get_project_service().get(req.projectId)
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found.")

    result = invoke_tool(req.tool, req.args, project)

    # Mandatory audit of every MCP action, allowed or denied.
    get_audit_service().record(
        actor=principal.id,
        action="mcp.invoke",
        resource_type="mcp_tool",
        resource_id=req.tool,
        project_id=req.projectId,
        outcome="allowed" if result.allowed else "denied",
        detail={"reason": result.policyReason},
    )
    return result


# ===========================================================================
# Secure MCP Gateway (external MCP servers via controlled gateway)
# ===========================================================================
from ..mcp import (  # noqa: E402
    ApprovalRequest,
    InvokeRequest,
    McpAuditEvent,
    McpInvocation,
    McpServerConfig,
    McpToolPolicy,
    PolicyPatchRequest,
    ServerCreateRequest,
    ServerPatchRequest,
    ServerType,
    Transport,
    approve,
    discover_tools,
    get_gateway_registry,
    get_mcp_audit,
    invoke,
    reject,
)
from ..mcp.mcp_types import McpToolDescriptor  # noqa: E402


@router.get("/mcp/servers", response_model=list[McpServerConfig])
def list_servers() -> list[McpServerConfig]:
    return get_gateway_registry().list_servers()


@router.post("/mcp/servers", response_model=McpServerConfig)
def create_server(req: ServerCreateRequest, principal: Principal = Depends(get_principal)) -> McpServerConfig:
    server = McpServerConfig(
        name=req.name, serverType=req.serverType, transport=req.transport,
        command=req.command, args=req.args, endpoint=req.endpoint, notes=req.notes,
        enabled=False, community=True,  # new servers start DISABLED and flagged for review
    )
    get_gateway_registry().add_server(server)
    get_audit_service().record(actor=principal.id, action="mcp.server.create", resource_type="mcp_server", resource_id=server.id, detail={"type": server.serverType.value})
    return server


@router.patch("/mcp/servers/{server_id}", response_model=McpServerConfig)
def patch_server(server_id: str, req: ServerPatchRequest, principal: Principal = Depends(get_principal)) -> McpServerConfig:
    registry = get_gateway_registry()
    server = registry.get_server(server_id)
    if server is None:
        raise HTTPException(status_code=404, detail="Server not found.")
    reseed = False
    if req.enabled is not None:
        server.enabled = req.enabled
        reseed = True
    if req.defaultPermission is not None:
        server.defaultPermission = req.defaultPermission
        reseed = True
    if req.allowedTools is not None:
        server.allowedTools = req.allowedTools
    if req.blockedTools is not None:
        server.blockedTools = req.blockedTools
    if req.allowedDomains is not None:
        server.allowedDomains = req.allowedDomains
    if req.allowedRoots is not None:
        server.allowedRoots = req.allowedRoots
    if req.timeoutMs is not None:
        server.timeoutMs = req.timeoutMs
    if req.notes is not None:
        server.notes = req.notes
    registry.update_server(server, reseed_policies=reseed)
    get_audit_service().record(actor=principal.id, action="mcp.server.patch", resource_type="mcp_server", resource_id=server_id, detail={"enabled": server.enabled})
    return server


@router.get("/mcp/servers/{server_id}/tools", response_model=list[McpToolDescriptor])
def server_tools(server_id: str) -> list[McpToolDescriptor]:
    server = get_gateway_registry().get_server(server_id)
    if server is None:
        raise HTTPException(status_code=404, detail="Server not found.")
    return discover_tools(server)


@router.post("/mcp/invoke", response_model=McpInvocation)
def gateway_invoke(req: InvokeRequest, principal: Principal = Depends(get_principal)) -> McpInvocation:
    if req.projectId:
        if get_project_service().get(req.projectId) is None:
            raise HTTPException(status_code=404, detail="Project not found.")
    result = invoke(req, principal.id)
    get_audit_service().record(
        actor=principal.id, action="mcp.gateway.invoke", resource_type="mcp_invocation", resource_id=result.id,
        project_id=req.projectId, outcome="allowed" if result.status.value in ("succeeded", "running", "queued") else "denied",
        detail={"server": result.serverName, "tool": result.toolName, "status": result.status.value, "risk": result.riskLevel.value},
    )
    return result


@router.get("/mcp/invocations", response_model=list[McpInvocation])
def list_invocations(project_id: str | None = None) -> list[McpInvocation]:
    return get_gateway_registry().list_invocations(project_id)


@router.post("/mcp/invocations/{inv_id}/approve", response_model=McpInvocation)
def approve_invocation(inv_id: str, req: ApprovalRequest | None = None, principal: Principal = Depends(get_principal)) -> McpInvocation:
    inv = get_gateway_registry().get_invocation(inv_id)
    if inv is None:
        raise HTTPException(status_code=404, detail="Invocation not found.")
    result = approve(inv_id, principal.id)
    get_audit_service().record(actor=principal.id, action="mcp.gateway.approve", resource_type="mcp_invocation", resource_id=inv_id, project_id=inv.projectId, detail={"tool": inv.toolName})
    return result or inv


@router.post("/mcp/invocations/{inv_id}/reject", response_model=McpInvocation)
def reject_invocation(inv_id: str, req: ApprovalRequest | None = None, principal: Principal = Depends(get_principal)) -> McpInvocation:
    result = reject(inv_id, principal.id, req.note if req else "")
    if result is None:
        raise HTTPException(status_code=404, detail="Invocation not found.")
    get_audit_service().record(actor=principal.id, action="mcp.gateway.reject", resource_type="mcp_invocation", resource_id=inv_id, project_id=result.projectId, detail={"tool": result.toolName})
    return result


@router.get("/mcp/audit", response_model=list[McpAuditEvent])
def gateway_audit(project_id: str | None = None, server_id: str | None = None, tool_name: str | None = None, status: str | None = None, limit: int = 300) -> list[McpAuditEvent]:
    return get_mcp_audit().list_events(project_id=project_id, server_id=server_id, tool_name=tool_name, status=status, limit=limit)


@router.get("/mcp/policies", response_model=list[McpToolPolicy])
def list_policies(server_id: str | None = None) -> list[McpToolPolicy]:
    return get_gateway_registry().list_policies(server_id)


@router.patch("/mcp/policies/{policy_id}", response_model=McpToolPolicy)
def patch_policy(policy_id: str, req: PolicyPatchRequest, principal: Principal = Depends(get_principal)) -> McpToolPolicy:
    registry = get_gateway_registry()
    policy = registry.get_policy_by_id(policy_id)
    if policy is None:
        raise HTTPException(status_code=404, detail="Policy not found.")
    if req.permission is not None:
        policy.permission = req.permission
    if req.allowedScopes is not None:
        policy.allowedScopes = req.allowedScopes
    if req.blockedArguments is not None:
        policy.blockedArguments = req.blockedArguments
    if req.maxResultSize is not None:
        policy.maxResultSize = req.maxResultSize
    if req.requiresUserConfirmation is not None:
        policy.requiresUserConfirmation = req.requiresUserConfirmation
    if req.auditLevel is not None:
        policy.auditLevel = req.auditLevel
    if req.notes is not None:
        policy.notes = req.notes
    registry.set_policy(policy)
    get_audit_service().record(actor=principal.id, action="mcp.policy.patch", resource_type="mcp_policy", resource_id=policy_id, detail={"permission": policy.permission.value})
    return policy


# Keep imports referenced for the response models.
_ = (ServerType, Transport)
