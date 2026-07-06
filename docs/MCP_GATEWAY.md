# MCP Gateway

Bloomii's hardware agents can use external tools through the **Model Context
Protocol (MCP)** — but only through a controlled gateway. Agents are **never**
wired directly to arbitrary MCP servers.

## Core rule: DEFAULT DENY

No tool runs unless **all** of these hold:

1. Its server is **enabled** in the registry.
2. The tool is **allow-listed** (and not block-listed).
3. A per-tool **policy** permits it (not `disabled`).
4. Arguments pass **safety checks** (no secret keys, fetch domain allow-list,
   filesystem sandbox, read-only forbids writes).

Write or high-risk tools additionally require **human approval** before running.

## Guided setup

Open **Cloud Platform → MCP Setup** (9 steps):

1. Enable gateway (already enforced on the backend).
2. Add the **Azure MCP** server (read-only).
3. Discover its tools (read-only).
4. Apply safe default policies (already applied).
5. Optionally add **GitHub MCP** (community/public — review first).
6. Add the **Custom Bloomii MCP** server.
7. Review the approval policy.
8. Test a **read-only** Bloomii tool call.
9. Finish.

## Custom Bloomii MCP server

Exposes hardware-only, **proposal-only** tools grounded in the current project:
`get_current_revision`, `query_knowledge_graph`, `get_design_rule_results`,
`get_fmea_top_risks`, `get_traceability_gaps`, `get_component_mapping`,
`get_pcb_constraints`, `get_test_plan_summary`, `get_bringup_status`,
`get_pilot_pack_status`, `create_proposed_action` (write, proposal-only),
`export_hardware_review_pack`. Write tools never mutate the design directly.

## Safety guarantees

- **Output sanitization** — secrets, tokens, and account keys are redacted;
  outputs are scanned for prompt-injection markers before reaching a model.
- **Rate limits + timeouts** per server.
- **Full audit** of every invocation (see the Audit Log tab).
- **Community servers** are flagged and require explicit review before enabling.

See [AI_AGENT_GUARDRAILS.md](AI_AGENT_GUARDRAILS.md) and
[SECURITY_MODEL.md](SECURITY_MODEL.md).
