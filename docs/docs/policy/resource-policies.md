---
sidebar_position: 4
title: Resource Policies
description: Resource access control and quota management
---

# Resource Policies

## Resource Types

### MAS Resource Classification

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       MAS Resource Hierarchy                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   Compute Resources              Data Resources              API Resources   │
│   ─────────────────              ──────────────              ─────────────  │
│                                                                              │
│   ┌─────────────┐               ┌─────────────┐            ┌─────────────┐ │
│   │  LLM Tokens │               │  Knowledge  │            │   Tools     │ │
│   │  (OpenAI,   │               │   Graph     │            │  (Search,   │ │
│   │  Anthropic) │               │   (Neo4j)   │            │   Execute)  │ │
│   └─────────────┘               └─────────────┘            └─────────────┘ │
│                                                                              │
│   ┌─────────────┐               ┌─────────────┐            ┌─────────────┐ │
│   │   Memory    │               │   Files &   │            │  External   │ │
│   │   (Redis)   │               │   Storage   │            │    APIs     │ │
│   └─────────────┘               └─────────────┘            └─────────────┘ │
│                                                                              │
│   ┌─────────────┐               ┌─────────────┐            ┌─────────────┐ │
│   │   Workflow  │               │   Secrets   │            │  Database   │ │
│   │   Slots     │               │   Vault     │            │   Access    │ │
│   └─────────────┘               └─────────────┘            └─────────────┘ │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Token Quota Policies

### LLM Token Management

```rego
package mas.quotas.tokens

import future.keywords.if
import future.keywords.in

# Token quotas per agent type (per hour)
token_quotas := {
    "supervisor": {
        "gpt-4": 100000,
        "gpt-3.5-turbo": 500000,
        "claude-3-opus": 50000,
        "claude-3-sonnet": 200000
    },
    "worker": {
        "gpt-4": 50000,
        "gpt-3.5-turbo": 200000,
        "claude-3-opus": 25000,
        "claude-3-sonnet": 100000
    },
    "specialist": {
        "gpt-4": 75000,
        "gpt-3.5-turbo": 300000,
        "claude-3-opus": 40000,
        "claude-3-sonnet": 150000
    }
}

# Get agent's current usage
current_usage := data.token_usage[input.agent.id][input.model].hour_total

# Get quota for agent/model combination
quota := token_quotas[input.agent.type][input.model]

# Check if within quota
within_quota if {
    current_usage + input.requested_tokens <= quota
}

# Calculate remaining tokens
remaining := quota - current_usage

# Allow if within quota
default allow := false

allow if {
    within_quota
}

# Provide quota information
quota_info := {
    "model": input.model,
    "quota": quota,
    "used": current_usage,
    "remaining": remaining,
    "requested": input.requested_tokens,
    "would_exceed": not within_quota
}
```

### Rate Limiting

```rego
package mas.quotas.rate_limit

import future.keywords.if

# Rate limits per agent type (per minute)
rate_limits := {
    "supervisor": {
        "llm_calls": 60,
        "tool_executions": 100,
        "messages": 200
    },
    "worker": {
        "llm_calls": 30,
        "tool_executions": 50,
        "messages": 100
    },
    "specialist": {
        "llm_calls": 45,
        "tool_executions": 75,
        "messages": 150
    }
}

# Get current minute's call count
current_calls := count([
    c |
    c := data.call_log[input.agent.id][_]
    c.timestamp > time.now_ns() - 60000000000  # 60 seconds in nanoseconds
    c.type == input.call_type
])

# Get limit
limit := rate_limits[input.agent.type][input.call_type]

# Check rate limit
within_rate_limit if {
    current_calls < limit
}

default allow := false

allow if {
    within_rate_limit
}

# Rate limit info for response
rate_limit_info := {
    "limit": limit,
    "current": current_calls,
    "remaining": limit - current_calls,
    "reset_at": time.now_ns() + 60000000000
}
```

## Tool Access Policies

### Tool Permission Matrix

```rego
package mas.tools.access

import future.keywords.if
import future.keywords.in

# Tool classification by risk level
tool_classifications := {
    "web_search": {"risk": "low", "requires_approval": false},
    "file_read": {"risk": "medium", "requires_approval": false},
    "file_write": {"risk": "high", "requires_approval": true},
    "code_execution": {"risk": "critical", "requires_approval": true},
    "database_query": {"risk": "medium", "requires_approval": false},
    "database_write": {"risk": "high", "requires_approval": true},
    "external_api": {"risk": "medium", "requires_approval": false},
    "send_email": {"risk": "high", "requires_approval": true}
}

# Agent tool permissions
agent_tool_permissions := {
    "supervisor": ["web_search", "file_read", "file_write", "database_query", "database_write", "external_api", "send_email"],
    "worker": ["web_search", "file_read", "database_query", "external_api"],
    "specialist": ["web_search", "file_read", "file_write", "database_query", "code_execution"],
    "coordinator": ["web_search", "database_query", "send_email"]
}

# Check if agent has tool permission
has_tool_permission if {
    input.tool in agent_tool_permissions[input.agent.type]
}

# Check if approval is required
requires_approval if {
    tool_classifications[input.tool].requires_approval == true
}

# Check if approval was granted
approval_granted if {
    input.context.approved == true
    input.context.approver_type == "supervisor"
}

# Main allow rule
default allow := false

allow if {
    has_tool_permission
    not requires_approval
}

allow if {
    has_tool_permission
    requires_approval
    approval_granted
}

# Denial reasons
deny_reasons contains reason if {
    not has_tool_permission
    reason := sprintf("Agent type '%s' does not have permission for tool '%s'", [input.agent.type, input.tool])
}

deny_reasons contains reason if {
    has_tool_permission
    requires_approval
    not approval_granted
    reason := sprintf("Tool '%s' requires supervisor approval", [input.tool])
}
```

### Tool Execution Constraints

```rego
package mas.tools.constraints

import future.keywords.if

# File operation constraints
file_constraints := {
    "allowed_paths": ["/data/", "/tmp/", "/workspace/"],
    "blocked_extensions": [".exe", ".sh", ".bat", ".ps1"],
    "max_file_size_mb": 100
}

# Validate file path
valid_file_path if {
    some allowed_path in file_constraints.allowed_paths
    startswith(input.file_path, allowed_path)
}

# Validate file extension
valid_extension if {
    ext := lower(input.file_path)
    not any_blocked_extension(ext)
}

any_blocked_extension(path) if {
    some blocked in file_constraints.blocked_extensions
    endswith(path, blocked)
}

# Code execution constraints
code_constraints := {
    "allowed_languages": ["python", "javascript", "sql"],
    "max_execution_time_seconds": 30,
    "max_memory_mb": 512,
    "sandbox_required": true
}

valid_code_execution if {
    input.language in code_constraints.allowed_languages
    input.context.sandbox_enabled == true
    input.timeout <= code_constraints.max_execution_time_seconds
}

# API call constraints
api_constraints := {
    "allowed_domains": ["api.github.com", "api.openai.com", "*.internal.com"],
    "blocked_domains": ["*.malware.com", "localhost"],
    "require_https": true
}

valid_api_call if {
    domain := parse_domain(input.url)
    domain_allowed(domain)
    not domain_blocked(domain)
    startswith(input.url, "https://")
}

domain_allowed(domain) if {
    some pattern in api_constraints.allowed_domains
    glob.match(pattern, [], domain)
}

domain_blocked(domain) if {
    some pattern in api_constraints.blocked_domains
    glob.match(pattern, [], domain)
}

parse_domain(url) := domain if {
    parts := split(url, "/")
    domain := parts[2]
}
```

## Data Access Policies

### Data Classification

```rego
package mas.data.classification

import future.keywords.if
import future.keywords.in

# Data classification levels
classifications := {
    "public": 0,
    "internal": 1,
    "confidential": 2,
    "restricted": 3
}

# Agent clearance levels
agent_clearances := {
    "supervisor": "restricted",
    "worker": "internal",
    "specialist": "confidential",
    "coordinator": "confidential"
}

# Get data classification
data_level := classifications[data.data_classifications[input.resource_path]]

# Get agent clearance
agent_level := classifications[agent_clearances[input.agent.type]]

# Check clearance
has_clearance if {
    agent_level >= data_level
}

default allow := false

allow if {
    has_clearance
}

# Additional rules for restricted data
allow if {
    data_level == classifications["restricted"]
    input.context.justification != ""
    input.context.approved_by != ""
}
```

## Python Implementation

```python
from dataclasses import dataclass
from typing import Dict, Any, Optional
from datetime import datetime, timedelta
import httpx

@dataclass
class QuotaStatus:
    allowed: bool
    limit: int
    used: int
    remaining: int
    reset_at: datetime

class ResourcePolicyService:
    def __init__(self, opa_url: str, redis_client):
        self.opa_url = opa_url
        self.client = httpx.AsyncClient()
        self.redis = redis_client

    async def check_token_quota(
        self,
        agent_id: str,
        agent_type: str,
        model: str,
        requested_tokens: int
    ) -> QuotaStatus:
        """Check if agent has sufficient token quota"""
        # Get current usage from Redis
        usage_key = f"token_usage:{agent_id}:{model}:hour"
        current_usage = int(await self.redis.get(usage_key) or 0)

        response = await self.client.post(
            f"{self.opa_url}/v1/data/mas/quotas/tokens",
            json={
                "input": {
                    "agent": {"id": agent_id, "type": agent_type},
                    "model": model,
                    "requested_tokens": requested_tokens
                }
            }
        )

        result = response.json().get("result", {})
        quota_info = result.get("quota_info", {})

        return QuotaStatus(
            allowed=result.get("allow", False),
            limit=quota_info.get("quota", 0),
            used=quota_info.get("used", 0),
            remaining=quota_info.get("remaining", 0),
            reset_at=datetime.now() + timedelta(hours=1)
        )

    async def record_token_usage(
        self,
        agent_id: str,
        model: str,
        tokens_used: int
    ):
        """Record token usage in Redis"""
        usage_key = f"token_usage:{agent_id}:{model}:hour"
        await self.redis.incrby(usage_key, tokens_used)
        await self.redis.expire(usage_key, 3600)  # 1 hour TTL

    async def check_rate_limit(
        self,
        agent_id: str,
        agent_type: str,
        call_type: str
    ) -> QuotaStatus:
        """Check rate limit for agent"""
        # Get current call count
        calls_key = f"rate_limit:{agent_id}:{call_type}:minute"
        current_calls = int(await self.redis.get(calls_key) or 0)

        response = await self.client.post(
            f"{self.opa_url}/v1/data/mas/quotas/rate_limit",
            json={
                "input": {
                    "agent": {"id": agent_id, "type": agent_type},
                    "call_type": call_type
                }
            }
        )

        result = response.json().get("result", {})
        info = result.get("rate_limit_info", {})

        return QuotaStatus(
            allowed=result.get("allow", False),
            limit=info.get("limit", 0),
            used=info.get("current", 0),
            remaining=info.get("remaining", 0),
            reset_at=datetime.now() + timedelta(minutes=1)
        )

    async def check_tool_access(
        self,
        agent_id: str,
        agent_type: str,
        tool: str,
        context: Dict[str, Any] = None
    ) -> Dict[str, Any]:
        """Check if agent can use a tool"""
        response = await self.client.post(
            f"{self.opa_url}/v1/data/mas/tools/access",
            json={
                "input": {
                    "agent": {"id": agent_id, "type": agent_type},
                    "tool": tool,
                    "context": context or {}
                }
            }
        )

        result = response.json().get("result", {})
        return {
            "allowed": result.get("allow", False),
            "requires_approval": result.get("requires_approval", False),
            "deny_reasons": result.get("deny_reasons", [])
        }

# Usage with LLM calls
class QuotaAwareLLMClient:
    def __init__(self, policy_service: ResourcePolicyService, llm_client):
        self.policy = policy_service
        self.llm = llm_client

    async def invoke(
        self,
        agent_id: str,
        agent_type: str,
        model: str,
        messages: list,
        estimated_tokens: int = 1000
    ):
        # Check quota before calling
        quota = await self.policy.check_token_quota(
            agent_id, agent_type, model, estimated_tokens
        )

        if not quota.allowed:
            raise QuotaExceededError(
                f"Token quota exceeded. Used: {quota.used}/{quota.limit}"
            )

        # Make LLM call
        response = await self.llm.chat.completions.create(
            model=model,
            messages=messages
        )

        # Record actual usage
        tokens_used = response.usage.total_tokens
        await self.policy.record_token_usage(agent_id, model, tokens_used)

        return response

class QuotaExceededError(Exception):
    pass
```

## Summary

| Resource Type | Policy Package | Enforcement |
|---------------|----------------|-------------|
| LLM Tokens | `mas.quotas.tokens` | Per-hour quotas |
| API Calls | `mas.quotas.rate_limit` | Per-minute limits |
| Tools | `mas.tools.access` | Permission + approval |
| Data | `mas.data.classification` | Clearance levels |
