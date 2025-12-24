---
sidebar_position: 3
title: Agent Monitoring
description: Real-time agent monitoring with Grafana
---

# Agent Monitoring

## Key Metrics

```python
from opentelemetry import metrics

meter = metrics.get_meter("mas.agents")

# Agent status gauge
agent_status = meter.create_observable_gauge(
    "agent.status",
    callbacks=[lambda: observe_agent_status()],
    description="Current agent status"
)

# Task counter
tasks_total = meter.create_counter(
    "agent.tasks.total",
    description="Total tasks processed"
)

# Task duration histogram
task_duration = meter.create_histogram(
    "agent.task.duration",
    unit="ms",
    description="Task execution duration"
)

# LLM token counter
llm_tokens = meter.create_counter(
    "agent.llm.tokens",
    description="LLM tokens consumed"
)
```

## Dashboard Panels

### Agent Status Grid

```json
{
  "title": "Agent Status",
  "type": "table",
  "targets": [{
    "expr": "agent_status",
    "format": "table"
  }],
  "transformations": [{
    "id": "organize",
    "options": {
      "renameByName": {
        "agent_id": "Agent",
        "agent_type": "Type",
        "Value": "Status"
      }
    }
  }]
}
```

### Task Throughput

```json
{
  "title": "Task Throughput",
  "type": "timeseries",
  "targets": [{
    "expr": "sum by (agent_type) (rate(agent_tasks_total[5m]))",
    "legendFormat": "{{agent_type}}"
  }]
}
```

### Token Usage by Model

```json
{
  "title": "Token Usage",
  "type": "piechart",
  "targets": [{
    "expr": "sum by (model) (increase(agent_llm_tokens[1h]))"
  }]
}
```

## Trace Exploration

```logql
# Link to traces from logs
{service="mas-agents"} | json | trace_id != ""
```

## Summary

| Metric | Type | Purpose |
|--------|------|---------|
| agent.status | Gauge | Health |
| agent.tasks.total | Counter | Throughput |
| agent.task.duration | Histogram | Latency |
| agent.llm.tokens | Counter | Cost |
