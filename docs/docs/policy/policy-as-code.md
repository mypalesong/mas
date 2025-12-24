---
sidebar_position: 2
title: Policy as Code
description: Implementing policies as code with OPA and Rego
---

# Policy as Code

## Overview

Policy as Code (PaC) treats authorization rules as software artifacts that can be versioned, tested, and deployed.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      Policy as Code Lifecycle                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐            │
│   │  Write   │───►│   Test   │───►│  Review  │───►│  Deploy  │            │
│   │  Policy  │    │  Policy  │    │  Policy  │    │  Policy  │            │
│   └──────────┘    └──────────┘    └──────────┘    └──────────┘            │
│        │               │               │               │                    │
│        ▼               ▼               ▼               ▼                    │
│   ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐            │
│   │  .rego   │    │ Unit +   │    │   PR +   │    │ OPA      │            │
│   │  files   │    │ Integ    │    │ Approval │    │ Bundle   │            │
│   └──────────┘    └──────────┘    └──────────┘    └──────────┘            │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Rego Language Fundamentals

### Basic Structure

```rego
# Package declaration
package mas.authorization

# Import statements
import future.keywords.if
import future.keywords.in
import future.keywords.contains

# Default rule value
default allow := false

# Rule definition
allow if {
    # All conditions must be true
    condition_1
    condition_2
    condition_3
}

# Alternative rule (OR logic)
allow if {
    alternative_condition
}
```

### Data Types and Operations

```rego
package mas.examples

# Scalars
string_val := "hello"
number_val := 42
bool_val := true
null_val := null

# Composites
array_val := [1, 2, 3, 4, 5]
object_val := {"key": "value", "nested": {"a": 1}}
set_val := {1, 2, 3}

# Comprehensions
doubled := [x * 2 | x := array_val[_]]
filtered := {x | x := array_val[_]; x > 2}
mapped := {k: v * 2 | some k, v in object_val}

# Built-in functions
contains_hello := contains(string_val, "ello")
count_items := count(array_val)
sum_items := sum(array_val)
```

## MAS Policy Patterns

### Role-Based Access Control

```rego
package mas.rbac

import future.keywords.if
import future.keywords.in

# Role definitions
roles := {
    "supervisor": {
        "permissions": ["delegate", "evaluate", "view_all", "manage_agents"]
    },
    "worker": {
        "permissions": ["execute", "report", "view_assigned"]
    },
    "specialist": {
        "permissions": ["execute", "view_domain", "suggest"]
    }
}

# Check if agent has permission
has_permission(agent_type, permission) if {
    role := roles[agent_type]
    permission in role.permissions
}

# Allow rule
default allow := false

allow if {
    has_permission(input.agent.type, input.action)
}

# Deny with reason
deny contains reason if {
    not allow
    reason := sprintf(
        "Agent type '%s' lacks permission for action '%s'",
        [input.agent.type, input.action]
    )
}
```

### Attribute-Based Access Control

```rego
package mas.abac

import future.keywords.if
import future.keywords.in

# Time-based access
within_business_hours if {
    time.clock(time.now_ns())[0] >= 9
    time.clock(time.now_ns())[0] < 17
}

# Location-based access
in_allowed_region if {
    input.context.region in data.allowed_regions
}

# Resource sensitivity
resource_sensitivity := data.resource_classifications[input.resource]

agent_clearance := data.agent_clearances[input.agent.id]

clearance_sufficient if {
    clearance_levels := {"public": 0, "internal": 1, "confidential": 2, "secret": 3}
    clearance_levels[agent_clearance] >= clearance_levels[resource_sensitivity]
}

# Combined ABAC rule
default allow := false

allow if {
    within_business_hours
    in_allowed_region
    clearance_sufficient
}
```

### Hierarchical Authorization

```rego
package mas.hierarchy

import future.keywords.if
import future.keywords.in

# Check if agent is in hierarchy chain
is_supervisor_of(supervisor_id, agent_id) if {
    agent_id in data.agent_hierarchy[supervisor_id].direct_reports
}

is_supervisor_of(supervisor_id, agent_id) if {
    intermediate := data.agent_hierarchy[supervisor_id].direct_reports[_]
    is_supervisor_of(intermediate, agent_id)
}

# Supervisor can delegate to subordinates
allow if {
    input.action == "delegate_task"
    is_supervisor_of(input.agent.id, input.target_agent)
}

# Supervisor can view subordinate tasks
allow if {
    input.action == "view_task"
    input.task.assigned_to == input.agent.id
}

allow if {
    input.action == "view_task"
    is_supervisor_of(input.agent.id, input.task.assigned_to)
}
```

## Testing Policies

### Unit Tests

```rego
# mas_rbac_test.rego
package mas.rbac_test

import data.mas.rbac

# Test supervisor permissions
test_supervisor_can_delegate if {
    rbac.allow with input as {
        "agent": {"id": "agent-001", "type": "supervisor"},
        "action": "delegate"
    }
}

test_supervisor_can_evaluate if {
    rbac.allow with input as {
        "agent": {"id": "agent-001", "type": "supervisor"},
        "action": "evaluate"
    }
}

# Test worker permissions
test_worker_can_execute if {
    rbac.allow with input as {
        "agent": {"id": "agent-002", "type": "worker"},
        "action": "execute"
    }
}

test_worker_cannot_delegate if {
    not rbac.allow with input as {
        "agent": {"id": "agent-002", "type": "worker"},
        "action": "delegate"
    }
}

# Test deny reasons
test_deny_reason_provided if {
    reasons := rbac.deny with input as {
        "agent": {"id": "agent-002", "type": "worker"},
        "action": "delegate"
    }
    count(reasons) > 0
}
```

### Running Tests

```bash
# Run all tests
opa test policies/ -v

# Run specific test file
opa test policies/mas_rbac_test.rego -v

# Run with coverage
opa test policies/ --coverage --format=json
```

## Policy Bundles

### Bundle Structure

```
policies/
├── .manifest
├── mas/
│   ├── rbac.rego
│   ├── abac.rego
│   ├── hierarchy.rego
│   └── tools.rego
├── data/
│   ├── roles.json
│   ├── clearances.json
│   └── classifications.json
└── tests/
    ├── rbac_test.rego
    └── abac_test.rego
```

### Manifest File

```json
{
  "revision": "v1.2.0",
  "roots": ["mas", "data"],
  "metadata": {
    "created_at": "2024-01-15T10:00:00Z",
    "author": "policy-team"
  }
}
```

### Building Bundles

```bash
# Build bundle
opa build -b policies/ -o bundle.tar.gz

# Verify bundle
opa inspect bundle.tar.gz

# Sign bundle (optional)
opa sign --signing-key key.pem bundle.tar.gz
```

## Python Integration

### Policy Manager

```python
import httpx
import json
from pathlib import Path
from dataclasses import dataclass
from typing import Dict, List, Any, Optional

@dataclass
class PolicyTestResult:
    passed: bool
    test_name: str
    message: str = ""

class PolicyManager:
    def __init__(self, opa_url: str = "http://localhost:8181"):
        self.opa_url = opa_url
        self.client = httpx.AsyncClient()

    async def upload_policy(
        self,
        policy_id: str,
        rego_content: str
    ) -> bool:
        """Upload a policy to OPA"""
        response = await self.client.put(
            f"{self.opa_url}/v1/policies/{policy_id}",
            content=rego_content,
            headers={"Content-Type": "text/plain"}
        )
        return response.status_code == 200

    async def upload_data(
        self,
        data_path: str,
        data: Dict[str, Any]
    ) -> bool:
        """Upload data to OPA"""
        response = await self.client.put(
            f"{self.opa_url}/v1/data/{data_path}",
            json=data
        )
        return response.status_code == 204

    async def evaluate_policy(
        self,
        policy_path: str,
        input_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Evaluate a policy with input"""
        response = await self.client.post(
            f"{self.opa_url}/v1/data/{policy_path}",
            json={"input": input_data}
        )
        response.raise_for_status()
        return response.json().get("result", {})

    async def run_tests(
        self,
        policy_dir: Path
    ) -> List[PolicyTestResult]:
        """Run policy tests"""
        results = []

        # Find all test files
        test_files = list(policy_dir.glob("**/*_test.rego"))

        for test_file in test_files:
            # Upload test policy
            content = test_file.read_text()
            policy_id = test_file.stem

            # Run tests via OPA test API
            response = await self.client.post(
                f"{self.opa_url}/v1/query",
                json={
                    "query": f"data.{policy_id}[test_name]",
                    "input": {}
                }
            )

            if response.status_code == 200:
                result = response.json()
                for binding in result.get("result", []):
                    test_name = binding.get("test_name", "unknown")
                    results.append(PolicyTestResult(
                        passed=True,
                        test_name=test_name
                    ))

        return results

    async def deploy_bundle(
        self,
        bundle_path: Path
    ) -> bool:
        """Deploy a policy bundle"""
        with open(bundle_path, 'rb') as f:
            response = await self.client.post(
                f"{self.opa_url}/v1/bundles",
                content=f.read(),
                headers={"Content-Type": "application/gzip"}
            )
        return response.status_code == 200

# Usage
async def deploy_policies():
    manager = PolicyManager()

    # Upload RBAC policy
    rbac_policy = """
    package mas.rbac
    default allow := false
    allow if input.agent.type == "supervisor"
    """
    await manager.upload_policy("mas_rbac", rbac_policy)

    # Upload role data
    await manager.upload_data("roles", {
        "supervisor": {"permissions": ["delegate", "evaluate"]},
        "worker": {"permissions": ["execute"]}
    })

    # Evaluate
    result = await manager.evaluate_policy("mas/rbac", {
        "agent": {"type": "supervisor"},
        "action": "delegate"
    })
    print(f"Allowed: {result.get('allow', False)}")
```

## CI/CD Integration

### GitHub Actions

```yaml
name: Policy CI

on:
  push:
    paths:
      - 'policies/**'
  pull_request:
    paths:
      - 'policies/**'

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup OPA
        uses: open-policy-agent/setup-opa@v2
        with:
          version: latest

      - name: Run policy tests
        run: opa test policies/ -v

      - name: Check policy formatting
        run: opa fmt --diff policies/

      - name: Build bundle
        run: opa build -b policies/ -o bundle.tar.gz

      - name: Upload bundle
        uses: actions/upload-artifact@v3
        with:
          name: policy-bundle
          path: bundle.tar.gz
```

## Summary

| Concept | Description | Example |
|---------|-------------|---------|
| Package | Namespace for rules | `package mas.rbac` |
| Rule | Boolean expression | `allow if {...}` |
| Default | Fallback value | `default allow := false` |
| Comprehension | Transform data | `[x * 2 | x := arr[_]]` |
| Test | Verification | `test_name if {...}` |
| Bundle | Deployable unit | `opa build -b policies/` |
