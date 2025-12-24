---
sidebar_position: 4
title: Semantic Conventions
description: MAS-specific semantic conventions for telemetry
---

# Semantic Conventions

## Agent Attributes

```python
# Standard agent attributes
AGENT_ID = "agent.id"                    # Unique agent identifier
AGENT_TYPE = "agent.type"                # supervisor, worker, specialist
AGENT_NAME = "agent.name"                # Human-readable name
AGENT_CAPABILITIES = "agent.capabilities" # List of capabilities
AGENT_STATUS = "agent.status"            # active, idle, busy, error

# Task attributes
TASK_ID = "task.id"
TASK_TYPE = "task.type"
TASK_STATUS = "task.status"
TASK_PRIORITY = "task.priority"

# LLM attributes
LLM_MODEL = "llm.model"
LLM_PROVIDER = "llm.provider"
LLM_PROMPT_TOKENS = "llm.prompt_tokens"
LLM_COMPLETION_TOKENS = "llm.completion_tokens"
LLM_TOTAL_TOKENS = "llm.total_tokens"

# Tool attributes
TOOL_NAME = "tool.name"
TOOL_SUCCESS = "tool.success"
TOOL_DURATION_MS = "tool.duration_ms"
```

## Usage Example

```python
from opentelemetry import trace

tracer = trace.get_tracer("mas.agents")

with tracer.start_as_current_span("agent.execute") as span:
    span.set_attribute("agent.id", "agent-001")
    span.set_attribute("agent.type", "research")
    span.set_attribute("task.id", "task-123")
    span.set_attribute("llm.model", "gpt-4")
    span.set_attribute("llm.total_tokens", 1500)
```

## Summary

| Namespace | Purpose | Example |
|-----------|---------|---------|
| agent.* | Agent identity | agent.type |
| task.* | Task metadata | task.status |
| llm.* | LLM calls | llm.tokens |
| tool.* | Tool execution | tool.name |
