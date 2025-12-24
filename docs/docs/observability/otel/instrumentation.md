---
sidebar_position: 2
title: Instrumentation
description: Instrumenting multi-agent systems with OpenTelemetry
---

# Instrumentation

## Auto-Instrumentation

### Library Instrumentation

```python
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.instrumentation.redis import RedisInstrumentor
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor

# Instrument HTTP client
HTTPXClientInstrumentor().instrument()

# Instrument Redis
RedisInstrumentor().instrument()

# Instrument FastAPI
from fastapi import FastAPI
app = FastAPI()
FastAPIInstrumentor.instrument_app(app)
```

## Manual Instrumentation

### Agent Tracing

```python
from opentelemetry import trace
from opentelemetry.trace import Status, StatusCode
from functools import wraps
from typing import Any, Dict

tracer = trace.get_tracer("mas.agents")

def trace_agent_execution(agent_name: str):
    """Decorator to trace agent execution"""
    def decorator(func):
        @wraps(func)
        async def wrapper(self, *args, **kwargs):
            with tracer.start_as_current_span(
                f"agent.{agent_name}.execute",
                attributes={
                    "agent.id": getattr(self, 'agent_id', 'unknown'),
                    "agent.type": agent_name,
                    "agent.capabilities": str(getattr(self, 'capabilities', []))
                }
            ) as span:
                try:
                    result = await func(self, *args, **kwargs)
                    span.set_status(Status(StatusCode.OK))
                    return result
                except Exception as e:
                    span.set_status(Status(StatusCode.ERROR, str(e)))
                    span.record_exception(e)
                    raise
        return wrapper
    return decorator

class ResearchAgent:
    def __init__(self, agent_id: str):
        self.agent_id = agent_id
        self.capabilities = ["research", "summarize"]

    @trace_agent_execution("research")
    async def execute(self, task: Dict[str, Any]) -> Dict[str, Any]:
        with tracer.start_as_current_span("research.gather_data") as span:
            span.set_attribute("task.id", task.get("id"))
            data = await self.gather_data(task)

        with tracer.start_as_current_span("research.analyze") as span:
            span.set_attribute("data.size", len(str(data)))
            result = await self.analyze(data)

        return result
```

### LLM Call Tracing

```python
from opentelemetry import trace
from opentelemetry.trace import SpanKind

tracer = trace.get_tracer("mas.llm")

class TracedLLMClient:
    def __init__(self, client):
        self.client = client

    async def invoke(self, messages: list, model: str = "gpt-4", **kwargs):
        with tracer.start_as_current_span(
            "llm.invoke",
            kind=SpanKind.CLIENT,
            attributes={
                "llm.model": model,
                "llm.message_count": len(messages),
                "llm.temperature": kwargs.get("temperature", 1.0)
            }
        ) as span:
            try:
                response = await self.client.chat.completions.create(
                    model=model,
                    messages=messages,
                    **kwargs
                )

                # Record usage metrics
                span.set_attribute("llm.prompt_tokens", response.usage.prompt_tokens)
                span.set_attribute("llm.completion_tokens", response.usage.completion_tokens)
                span.set_attribute("llm.total_tokens", response.usage.total_tokens)
                span.set_attribute("llm.finish_reason", response.choices[0].finish_reason)

                return response

            except Exception as e:
                span.record_exception(e)
                span.set_status(Status(StatusCode.ERROR, str(e)))
                raise
```

### Tool Execution Tracing

```python
tracer = trace.get_tracer("mas.tools")

class TracedToolExecutor:
    def __init__(self, tools: Dict[str, callable]):
        self.tools = tools

    async def execute(self, tool_name: str, **kwargs) -> Any:
        with tracer.start_as_current_span(
            f"tool.{tool_name}",
            kind=SpanKind.INTERNAL,
            attributes={
                "tool.name": tool_name,
                "tool.args": str(kwargs)[:500]  # Truncate for safety
            }
        ) as span:
            if tool_name not in self.tools:
                span.set_status(Status(StatusCode.ERROR, "Tool not found"))
                raise ValueError(f"Unknown tool: {tool_name}")

            start_time = time.time()
            try:
                result = await self.tools[tool_name](**kwargs)
                duration = time.time() - start_time

                span.set_attribute("tool.duration_ms", duration * 1000)
                span.set_attribute("tool.success", True)

                return result

            except Exception as e:
                span.set_attribute("tool.success", False)
                span.record_exception(e)
                raise
```

## Metrics Instrumentation

```python
from opentelemetry import metrics

meter = metrics.get_meter("mas.agents")

# Counters
task_counter = meter.create_counter(
    "agent.tasks.total",
    description="Total tasks processed by agents"
)

# Histograms
task_duration = meter.create_histogram(
    "agent.task.duration",
    unit="ms",
    description="Task execution duration"
)

# Usage
task_counter.add(1, {"agent.type": "research", "status": "completed"})
task_duration.record(150.5, {"agent.type": "research", "task.type": "summarize"})
```

## Summary

| Instrumentation | Type | Use Case |
|-----------------|------|----------|
| HTTPXClient | Auto | HTTP calls |
| Agent execution | Manual | Core logic |
| LLM calls | Manual | Model inference |
| Tools | Manual | Tool execution |
