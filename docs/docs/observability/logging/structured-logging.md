---
sidebar_position: 3
title: Structured Logging
description: Structured logging best practices for MAS
---

# Structured Logging

## Log Format

```python
import structlog
from datetime import datetime

# Configure structlog for JSON output
structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.JSONRenderer()
    ],
    wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
    context_class=dict,
    logger_factory=structlog.PrintLoggerFactory(),
)

logger = structlog.get_logger()

# Log with structure
logger.info(
    "task.completed",
    agent_id="agent-001",
    task_id="task-123",
    duration_ms=150.5,
    tokens_used=1500
)
```

## Output

```json
{
  "timestamp": "2024-01-15T10:30:00Z",
  "level": "info",
  "event": "task.completed",
  "agent_id": "agent-001",
  "task_id": "task-123",
  "duration_ms": 150.5,
  "tokens_used": 1500
}
```

## Context Binding

```python
# Bind context for request duration
log = logger.bind(
    request_id="req-456",
    agent_id="agent-001"
)

# All subsequent logs include context
log.info("processing.started")
log.info("llm.called", model="gpt-4")
log.info("processing.completed")
```

## Standard Fields

| Field | Type | Description |
|-------|------|-------------|
| agent_id | string | Agent identifier |
| task_id | string | Task identifier |
| trace_id | string | Distributed trace ID |
| duration_ms | float | Operation duration |
| error | string | Error message |
