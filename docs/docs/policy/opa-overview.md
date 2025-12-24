---
sidebar_position: 1
title: OPA Overview
description: Open Policy Agent for Multi-Agent System authorization
---

# OPA Overview

## Why OPA for MAS?

Open Policy Agent (OPA) provides fine-grained, context-aware policy enforcement:
- **Agent authorization**: Which agents can perform which actions
- **Resource access**: Control access to tools, data, APIs
- **Dynamic policies**: Update policies without code changes
- **Audit logging**: Track all policy decisions

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       OPA in Multi-Agent Systems                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   Agent Request                                                              │
│        │                                                                     │
│        ▼                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                     Policy Enforcement Point                         │  │
│   │                                                                      │  │
│   │   Request: {                                                         │  │
│   │     "agent": "research-agent-001",                                   │  │
│   │     "action": "execute_tool",                                        │  │
│   │     "resource": "web_search",                                        │  │
│   │     "context": {...}                                                 │  │
│   │   }                                                                  │  │
│   │                              │                                        │  │
│   └──────────────────────────────┼───────────────────────────────────────┘  │
│                                  │                                          │
│                                  ▼                                          │
│   ┌─────────────────────────────────────────────────────────────────────┐  │
│   │                        OPA Engine                                    │  │
│   │                                                                      │  │
│   │   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐          │  │
│   │   │   Policy    │     │    Data     │     │  Decision   │          │  │
│   │   │   (Rego)    │  +  │   (JSON)    │  =  │   Result    │          │  │
│   │   └─────────────┘     └─────────────┘     └─────────────┘          │  │
│   │                                                                      │  │
│   └──────────────────────────────┼───────────────────────────────────────┘  │
│                                  │                                          │
│                                  ▼                                          │
│                         ┌───────────────┐                                   │
│                         │    Allow /    │                                   │
│                         │     Deny      │                                   │
│                         └───────────────┘                                   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Policy Examples

### Agent Authorization

```rego
# agent_authz.rego
package mas.authz

import future.keywords.if
import future.keywords.in

default allow := false

# Allow supervisors to delegate tasks
allow if {
    input.action == "delegate_task"
    input.agent.type == "supervisor"
    input.target_agent in data.agent_hierarchy[input.agent.id].subordinates
}

# Allow workers to execute their assigned tasks
allow if {
    input.action == "execute_task"
    input.agent.type == "worker"
    input.task.assigned_to == input.agent.id
}

# Allow agents to use tools they have permission for
allow if {
    input.action == "execute_tool"
    input.tool in data.agent_permissions[input.agent.id].allowed_tools
}

# Rate limiting check
allow if {
    input.action == "llm_call"
    agent_calls := count([c | c := data.call_history[input.agent.id]; c.timestamp > (time.now_ns() - 60000000000)])
    agent_calls < data.rate_limits[input.agent.type].calls_per_minute
}
```

### Tool Access Control

```rego
# tool_access.rego
package mas.tools

import future.keywords.if
import future.keywords.in

# Define tool risk levels
tool_risk_level := {
    "web_search": "low",
    "file_read": "medium",
    "file_write": "high",
    "code_execution": "critical",
    "api_call": "medium",
    "database_query": "high"
}

# Agent clearance levels
agent_clearance := {
    "research-agent": "medium",
    "code-agent": "critical",
    "analysis-agent": "medium",
    "supervisor-agent": "critical"
}

clearance_rank := {
    "low": 1,
    "medium": 2,
    "high": 3,
    "critical": 4
}

# Allow tool access if agent has sufficient clearance
allow_tool if {
    agent_level := agent_clearance[input.agent.type]
    tool_level := tool_risk_level[input.tool]
    clearance_rank[agent_level] >= clearance_rank[tool_level]
}

# Additional checks for critical tools
allow_tool if {
    input.tool == "code_execution"
    input.context.sandbox_enabled == true
    input.context.timeout_set == true
}

# Deny with reason
deny_reason := reason if {
    not allow_tool
    reason := sprintf("Agent %s lacks clearance for tool %s", [input.agent.type, input.tool])
}
```

### Resource Quotas

```rego
# quotas.rego
package mas.quotas

import future.keywords.if

# Token quotas per agent type per hour
token_quota := {
    "research-agent": 100000,
    "code-agent": 200000,
    "analysis-agent": 150000
}

# Check if agent is within quota
within_quota if {
    quota := token_quota[input.agent.type]
    used := data.token_usage[input.agent.id].hour_total
    remaining := quota - used
    input.requested_tokens <= remaining
}

# Calculate remaining quota
remaining_tokens := remaining if {
    quota := token_quota[input.agent.type]
    used := data.token_usage[input.agent.id].hour_total
    remaining := quota - used
}
```

## Python Integration

### OPA Client

```python
import httpx
from dataclasses import dataclass
from typing import Any, Dict, Optional

@dataclass
class PolicyDecision:
    allowed: bool
    reason: Optional[str] = None
    metadata: Optional[Dict] = None

class OPAClient:
    def __init__(self, opa_url: str = "http://localhost:8181"):
        self.opa_url = opa_url
        self.client = httpx.AsyncClient()

    async def evaluate(
        self,
        policy_path: str,
        input_data: Dict[str, Any]
    ) -> PolicyDecision:
        """Evaluate policy with input data"""
        response = await self.client.post(
            f"{self.opa_url}/v1/data/{policy_path}",
            json={"input": input_data}
        )
        response.raise_for_status()

        result = response.json().get("result", {})

        return PolicyDecision(
            allowed=result.get("allow", False),
            reason=result.get("deny_reason"),
            metadata=result
        )

    async def check_agent_action(
        self,
        agent_id: str,
        agent_type: str,
        action: str,
        resource: str,
        context: Dict = None
    ) -> PolicyDecision:
        """Check if agent can perform action on resource"""
        return await self.evaluate(
            "mas/authz",
            {
                "agent": {"id": agent_id, "type": agent_type},
                "action": action,
                "resource": resource,
                "context": context or {}
            }
        )

    async def check_tool_access(
        self,
        agent_id: str,
        agent_type: str,
        tool: str,
        context: Dict = None
    ) -> PolicyDecision:
        """Check if agent can use a tool"""
        return await self.evaluate(
            "mas/tools",
            {
                "agent": {"id": agent_id, "type": agent_type},
                "tool": tool,
                "context": context or {}
            }
        )

# Usage example
opa = OPAClient()

async def execute_tool_with_policy(
    agent_id: str,
    agent_type: str,
    tool_name: str,
    tool_args: Dict
) -> Any:
    # Check policy
    decision = await opa.check_tool_access(
        agent_id=agent_id,
        agent_type=agent_type,
        tool=tool_name,
        context={"args": tool_args}
    )

    if not decision.allowed:
        raise PolicyDeniedError(
            f"Tool access denied: {decision.reason}"
        )

    # Execute tool
    return await tool_registry.execute(tool_name, **tool_args)
```

### Policy Enforcement Decorator

```python
from functools import wraps

def require_policy(policy_path: str, build_input: callable):
    """Decorator to enforce OPA policy"""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            # Build policy input from function context
            policy_input = build_input(*args, **kwargs)

            # Evaluate policy
            decision = await opa.evaluate(policy_path, policy_input)

            if not decision.allowed:
                raise PolicyDeniedError(decision.reason)

            return await func(*args, **kwargs)
        return wrapper
    return decorator

# Usage
class AgentToolExecutor:
    @require_policy(
        "mas/tools",
        lambda self, tool, args: {
            "agent": {"id": self.agent_id, "type": self.agent_type},
            "tool": tool,
            "context": {"args": args}
        }
    )
    async def execute_tool(self, tool: str, args: dict):
        return await self._execute(tool, args)
```

## Data Updates

### Dynamic Policy Data

```python
class OPAPolicyManager:
    def __init__(self, opa_client: OPAClient):
        self.opa = opa_client

    async def update_agent_permissions(
        self,
        agent_id: str,
        permissions: Dict
    ):
        """Update agent permissions in OPA"""
        await self.opa.client.put(
            f"{self.opa.opa_url}/v1/data/agent_permissions/{agent_id}",
            json=permissions
        )

    async def update_rate_limits(
        self,
        agent_type: str,
        limits: Dict
    ):
        """Update rate limits for agent type"""
        await self.opa.client.put(
            f"{self.opa.opa_url}/v1/data/rate_limits/{agent_type}",
            json=limits
        )

    async def record_token_usage(
        self,
        agent_id: str,
        tokens: int
    ):
        """Record token usage for quota tracking"""
        current = await self._get_current_usage(agent_id)
        updated = {
            "hour_total": current.get("hour_total", 0) + tokens,
            "day_total": current.get("day_total", 0) + tokens,
            "last_updated": datetime.utcnow().isoformat()
        }
        await self.opa.client.put(
            f"{self.opa.opa_url}/v1/data/token_usage/{agent_id}",
            json=updated
        )
```

## Deployment

### Docker Compose

```yaml
services:
  opa:
    image: openpolicyagent/opa:latest
    ports:
      - "8181:8181"
    command:
      - "run"
      - "--server"
      - "--log-level=info"
      - "--set=decision_logs.console=true"
      - "/policies"
    volumes:
      - ./policies:/policies

  opa-bundle-server:
    image: nginx:alpine
    volumes:
      - ./bundles:/usr/share/nginx/html
    ports:
      - "8080:80"
```

### Policy Bundle Structure

```
policies/
├── mas/
│   ├── authz.rego
│   ├── tools.rego
│   ├── quotas.rego
│   └── data.json
└── .manifest
```

## Summary

| Policy Type | Use Case | Rego Pattern |
|------------|----------|--------------|
| Authorization | Agent actions | Role-based rules |
| Tool Access | Tool permissions | Clearance levels |
| Rate Limiting | API quotas | Counter checks |
| Resource Quotas | Token usage | Threshold rules |
