---
sidebar_position: 3
title: Agent Authorization
description: Fine-grained authorization for multi-agent systems
---

# Agent Authorization

## Authorization Model

### Agent Identity and Context

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Agent Authorization Context                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌───────────────────────────────────────────────────────────────────┐    │
│   │                        Authorization Request                       │    │
│   │                                                                    │    │
│   │   Subject (Agent)              Action              Resource       │    │
│   │   ─────────────────           ────────           ──────────       │    │
│   │   • agent_id                  • execute_tool     • tool_name      │    │
│   │   • agent_type                • delegate_task    • task_id        │    │
│   │   • capabilities              • access_data      • data_path      │    │
│   │   • session_id                • call_llm         • model_name     │    │
│   │                                                                    │    │
│   │   Context                                                          │    │
│   │   ───────                                                          │    │
│   │   • timestamp                 • workflow_id      • parent_task    │    │
│   │   • request_id                • environment      • metadata       │    │
│   └───────────────────────────────────────────────────────────────────┘    │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Authorization Policies

### Agent Action Authorization

```rego
package mas.agent_authz

import future.keywords.if
import future.keywords.in
import future.keywords.contains

# Default deny
default allow := false

# Agent capability matrix
agent_capabilities := {
    "supervisor": {
        "actions": ["delegate", "evaluate", "coordinate", "view_all"],
        "max_delegation_depth": 3,
        "can_create_agents": true
    },
    "worker": {
        "actions": ["execute", "report", "request_help"],
        "max_delegation_depth": 0,
        "can_create_agents": false
    },
    "specialist": {
        "actions": ["execute", "advise", "analyze"],
        "max_delegation_depth": 1,
        "can_create_agents": false
    },
    "coordinator": {
        "actions": ["delegate", "route", "monitor"],
        "max_delegation_depth": 2,
        "can_create_agents": true
    }
}

# Check if agent can perform action
can_perform_action(agent_type, action) if {
    caps := agent_capabilities[agent_type]
    action in caps.actions
}

# Basic action authorization
allow if {
    can_perform_action(input.agent.type, input.action)
}

# Delegation depth check
allow if {
    input.action == "delegate"
    caps := agent_capabilities[input.agent.type]
    input.context.current_depth <= caps.max_delegation_depth
}

# Agent creation authorization
allow if {
    input.action == "create_agent"
    caps := agent_capabilities[input.agent.type]
    caps.can_create_agents == true
}
```

### Task Authorization

```rego
package mas.task_authz

import future.keywords.if
import future.keywords.in

default allow := false

# Task ownership check
is_task_owner if {
    input.task.created_by == input.agent.id
}

is_task_assignee if {
    input.task.assigned_to == input.agent.id
}

# Supervisor can access subordinate tasks
is_supervisor_of_assignee if {
    input.task.assigned_to in data.agent_hierarchy[input.agent.id].subordinates
}

# Read access
allow if {
    input.action == "read_task"
    is_task_owner
}

allow if {
    input.action == "read_task"
    is_task_assignee
}

allow if {
    input.action == "read_task"
    is_supervisor_of_assignee
}

# Write access (more restrictive)
allow if {
    input.action == "update_task"
    is_task_assignee
    input.task.status != "completed"
}

allow if {
    input.action == "update_task"
    is_task_owner
}

# Complete task
allow if {
    input.action == "complete_task"
    is_task_assignee
}

# Cancel task
allow if {
    input.action == "cancel_task"
    is_task_owner
}

allow if {
    input.action == "cancel_task"
    is_supervisor_of_assignee
}
```

### Inter-Agent Communication

```rego
package mas.communication

import future.keywords.if
import future.keywords.in

default allow := false

# Communication rules
communication_allowed(sender_type, receiver_type) if {
    # Supervisors can message anyone
    sender_type == "supervisor"
}

communication_allowed(sender_type, receiver_type) if {
    # Workers can message supervisors
    sender_type == "worker"
    receiver_type == "supervisor"
}

communication_allowed(sender_type, receiver_type) if {
    # Workers can message peers in same team
    sender_type == "worker"
    receiver_type == "worker"
}

communication_allowed(sender_type, receiver_type) if {
    # Coordinators can message workers and specialists
    sender_type == "coordinator"
    receiver_type in ["worker", "specialist"]
}

# Direct message authorization
allow if {
    input.action == "send_message"
    communication_allowed(input.agent.type, input.target.type)
}

# Broadcast authorization (supervisors and coordinators only)
allow if {
    input.action == "broadcast"
    input.agent.type in ["supervisor", "coordinator"]
}

# Message content restrictions
message_allowed if {
    not contains_sensitive_data(input.message.content)
}

contains_sensitive_data(content) if {
    patterns := ["password", "api_key", "secret", "token"]
    some pattern in patterns
    contains(lower(content), pattern)
}
```

## Python Implementation

### Authorization Service

```python
from dataclasses import dataclass
from typing import Dict, Any, Optional, List
from enum import Enum
import httpx

class AuthzAction(Enum):
    EXECUTE_TOOL = "execute_tool"
    DELEGATE_TASK = "delegate_task"
    CREATE_AGENT = "create_agent"
    READ_TASK = "read_task"
    UPDATE_TASK = "update_task"
    SEND_MESSAGE = "send_message"
    CALL_LLM = "call_llm"

@dataclass
class AuthzRequest:
    agent_id: str
    agent_type: str
    action: AuthzAction
    resource: Dict[str, Any]
    context: Dict[str, Any] = None

@dataclass
class AuthzResponse:
    allowed: bool
    reason: Optional[str] = None
    constraints: Optional[Dict[str, Any]] = None

class AgentAuthorizationService:
    def __init__(self, opa_url: str = "http://localhost:8181"):
        self.opa_url = opa_url
        self.client = httpx.AsyncClient()

    async def authorize(self, request: AuthzRequest) -> AuthzResponse:
        """Check if agent action is authorized"""
        input_data = {
            "agent": {
                "id": request.agent_id,
                "type": request.agent_type
            },
            "action": request.action.value,
            "resource": request.resource,
            "context": request.context or {}
        }

        response = await self.client.post(
            f"{self.opa_url}/v1/data/mas/agent_authz",
            json={"input": input_data}
        )
        response.raise_for_status()

        result = response.json().get("result", {})

        return AuthzResponse(
            allowed=result.get("allow", False),
            reason=result.get("deny_reason"),
            constraints=result.get("constraints")
        )

    async def can_delegate_to(
        self,
        delegator_id: str,
        delegator_type: str,
        delegate_id: str,
        task: Dict[str, Any]
    ) -> AuthzResponse:
        """Check if agent can delegate task to another agent"""
        return await self.authorize(AuthzRequest(
            agent_id=delegator_id,
            agent_type=delegator_type,
            action=AuthzAction.DELEGATE_TASK,
            resource={"task": task, "delegate": delegate_id},
            context={"delegation_chain": task.get("delegation_chain", [])}
        ))

    async def can_access_task(
        self,
        agent_id: str,
        agent_type: str,
        task: Dict[str, Any],
        access_type: str = "read"
    ) -> AuthzResponse:
        """Check if agent can access a task"""
        action = AuthzAction.READ_TASK if access_type == "read" else AuthzAction.UPDATE_TASK
        return await self.authorize(AuthzRequest(
            agent_id=agent_id,
            agent_type=agent_type,
            action=action,
            resource={"task": task}
        ))

    async def can_communicate(
        self,
        sender_id: str,
        sender_type: str,
        receiver_id: str,
        receiver_type: str,
        message_type: str = "direct"
    ) -> AuthzResponse:
        """Check if agent can send message to another agent"""
        return await self.authorize(AuthzRequest(
            agent_id=sender_id,
            agent_type=sender_type,
            action=AuthzAction.SEND_MESSAGE,
            resource={
                "receiver": {"id": receiver_id, "type": receiver_type},
                "message_type": message_type
            }
        ))

# Decorator for authorization
def require_authorization(action: AuthzAction):
    """Decorator to enforce authorization on agent methods"""
    def decorator(func):
        async def wrapper(self, *args, **kwargs):
            # Extract agent context from self
            agent_id = getattr(self, 'agent_id', None)
            agent_type = getattr(self, 'agent_type', None)

            if not agent_id or not agent_type:
                raise AuthorizationError("Agent context not available")

            # Build resource from function arguments
            resource = kwargs.copy()

            # Check authorization
            authz = AgentAuthorizationService()
            response = await authz.authorize(AuthzRequest(
                agent_id=agent_id,
                agent_type=agent_type,
                action=action,
                resource=resource
            ))

            if not response.allowed:
                raise AuthorizationError(
                    f"Action {action.value} denied: {response.reason}"
                )

            return await func(self, *args, **kwargs)
        return wrapper
    return decorator

class AuthorizationError(Exception):
    pass

# Usage example
class WorkerAgent:
    def __init__(self, agent_id: str):
        self.agent_id = agent_id
        self.agent_type = "worker"

    @require_authorization(AuthzAction.EXECUTE_TOOL)
    async def execute_tool(self, tool_name: str, **kwargs):
        """Execute a tool with authorization check"""
        # Tool execution logic
        pass

    @require_authorization(AuthzAction.SEND_MESSAGE)
    async def send_message(self, receiver_id: str, content: str):
        """Send message with authorization check"""
        # Message sending logic
        pass
```

### Authorization Middleware

```python
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

class AuthorizationMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, authz_service: AgentAuthorizationService):
        super().__init__(app)
        self.authz = authz_service

    async def dispatch(self, request: Request, call_next):
        # Extract agent identity from request
        agent_id = request.headers.get("X-Agent-ID")
        agent_type = request.headers.get("X-Agent-Type")

        if not agent_id or not agent_type:
            return JSONResponse(
                {"error": "Missing agent identity"},
                status_code=401
            )

        # Map HTTP method to action
        action_map = {
            "GET": AuthzAction.READ_TASK,
            "POST": AuthzAction.EXECUTE_TOOL,
            "PUT": AuthzAction.UPDATE_TASK,
            "DELETE": AuthzAction.UPDATE_TASK
        }

        action = action_map.get(request.method)
        if action:
            response = await self.authz.authorize(AuthzRequest(
                agent_id=agent_id,
                agent_type=agent_type,
                action=action,
                resource={"path": request.url.path}
            ))

            if not response.allowed:
                return JSONResponse(
                    {"error": "Unauthorized", "reason": response.reason},
                    status_code=403
                )

        return await call_next(request)
```

## Audit Logging

```python
from datetime import datetime
import json

class AuthorizationAuditLog:
    def __init__(self, log_store):
        self.log_store = log_store

    async def log_decision(
        self,
        request: AuthzRequest,
        response: AuthzResponse,
        duration_ms: float
    ):
        """Log authorization decision for audit"""
        entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "agent_id": request.agent_id,
            "agent_type": request.agent_type,
            "action": request.action.value,
            "resource": request.resource,
            "allowed": response.allowed,
            "reason": response.reason,
            "duration_ms": duration_ms
        }

        await self.log_store.write(json.dumps(entry))

    async def get_decisions_for_agent(
        self,
        agent_id: str,
        start_time: datetime,
        end_time: datetime
    ) -> List[Dict]:
        """Query authorization decisions for an agent"""
        return await self.log_store.query({
            "agent_id": agent_id,
            "timestamp": {"$gte": start_time, "$lte": end_time}
        })
```

## Summary

| Authorization Type | Policy Package | Use Case |
|--------------------|----------------|----------|
| Action-based | `mas.agent_authz` | What can agent do |
| Task-based | `mas.task_authz` | Task access control |
| Communication | `mas.communication` | Inter-agent messaging |
| Resource-based | `mas.resource_authz` | Data access |
