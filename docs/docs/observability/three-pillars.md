---
sidebar_position: 2
title: Three Pillars
description: Traces, Metrics, and Logs for Multi-Agent Systems
---

# Three Pillars of Observability

## Distributed Tracing

### Trace Context Propagation

```python
from opentelemetry import trace
from opentelemetry.propagate import inject, extract
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

tracer = trace.get_tracer("mas.agent")
propagator = TraceContextTextMapPropagator()

class AgentMessage:
    def __init__(self, content: str, headers: dict = None):
        self.content = content
        self.headers = headers or {}

async def send_to_agent(target_agent: str, message: AgentMessage):
    """Send message with trace context"""
    with tracer.start_as_current_span("send_to_agent") as span:
        span.set_attribute("target.agent", target_agent)

        # Inject trace context into message headers
        inject(message.headers)

        await message_bus.send(target_agent, message)

async def receive_message(message: AgentMessage):
    """Receive message and extract trace context"""
    # Extract trace context from message headers
    context = extract(message.headers)

    with tracer.start_as_current_span(
        "receive_message",
        context=context
    ) as span:
        await process_message(message)
```

### Agent Span Hierarchy

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  Trace: Complex Research Task                                                │
│  trace_id: abc123...                                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ orchestrator.execute_workflow                         [2000ms]        │  │
│  │ span_id: span_001                                                     │  │
│  │                                                                       │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │  │
│  │  │ research_agent.process                             [800ms]      │ │  │
│  │  │ span_id: span_002, parent: span_001                             │ │  │
│  │  │                                                                  │ │  │
│  │  │  ┌────────────────────────────────────────────────────────────┐│ │  │
│  │  │  │ llm.generate                              [500ms]          ││ │  │
│  │  │  │ span_id: span_003, parent: span_002                        ││ │  │
│  │  │  │ attributes: model=gpt-4, tokens=1500                       ││ │  │
│  │  │  └────────────────────────────────────────────────────────────┘│ │  │
│  │  │                                                                  │ │  │
│  │  │  ┌────────────────────────────────────────────────────────────┐│ │  │
│  │  │  │ web_search.execute                        [200ms]          ││ │  │
│  │  │  │ span_id: span_004, parent: span_002                        ││ │  │
│  │  │  └────────────────────────────────────────────────────────────┘│ │  │
│  │  └─────────────────────────────────────────────────────────────────┘ │  │
│  │                                                                       │  │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │  │
│  │  │ analysis_agent.process                             [600ms]      │ │  │
│  │  │ span_id: span_005, parent: span_001                             │ │  │
│  │  │                                                                  │ │  │
│  │  │  ┌────────────────────────────────────────────────────────────┐│ │  │
│  │  │  │ llm.generate                              [450ms]          ││ │  │
│  │  │  │ span_id: span_006, parent: span_005                        ││ │  │
│  │  │  └────────────────────────────────────────────────────────────┘│ │  │
│  │  └─────────────────────────────────────────────────────────────────┘ │  │
│  │                                                                       │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Span Events and Attributes

```python
from opentelemetry.trace import SpanKind

async def execute_agent_task(task: dict):
    with tracer.start_as_current_span(
        "execute_agent_task",
        kind=SpanKind.INTERNAL,
        attributes={
            "agent.id": self.agent_id,
            "agent.type": self.__class__.__name__,
            "task.id": task["id"],
            "task.type": task["type"],
        }
    ) as span:
        # Add event for task start
        span.add_event("task_started", {
            "task.priority": task.get("priority", "normal")
        })

        # Execute LLM call
        with tracer.start_as_current_span(
            "llm.generate",
            kind=SpanKind.CLIENT
        ) as llm_span:
            llm_span.set_attribute("llm.model", "gpt-4")
            llm_span.set_attribute("llm.prompt_tokens", 500)

            response = await llm.generate(task["prompt"])

            llm_span.set_attribute("llm.completion_tokens", 300)
            llm_span.set_attribute("llm.total_tokens", 800)

        # Add event for significant milestone
        span.add_event("llm_response_received", {
            "response.length": len(response)
        })

        # Process result
        result = process_response(response)

        span.set_attribute("result.success", True)
        span.add_event("task_completed")

        return result
```

## Metrics

### Agent Metrics

```python
from opentelemetry import metrics
from opentelemetry.metrics import Observation

meter = metrics.get_meter("mas.agent")

# Task metrics
task_counter = meter.create_counter(
    "mas.agent.tasks.total",
    description="Total tasks processed by agent",
    unit="1"
)

task_duration = meter.create_histogram(
    "mas.agent.task.duration",
    description="Task processing duration",
    unit="ms"
)

# LLM metrics
llm_tokens = meter.create_counter(
    "mas.llm.tokens.total",
    description="Total LLM tokens consumed",
    unit="1"
)

llm_latency = meter.create_histogram(
    "mas.llm.latency",
    description="LLM API call latency",
    unit="ms"
)

llm_errors = meter.create_counter(
    "mas.llm.errors.total",
    description="LLM API errors",
    unit="1"
)

# Agent state
def get_active_conversations():
    return len(conversation_registry.active)

meter.create_observable_gauge(
    "mas.agent.conversations.active",
    callbacks=[lambda options: [Observation(get_active_conversations())]],
    description="Number of active conversations"
)

class InstrumentedAgent:
    async def process_task(self, task: dict):
        start_time = time.time()
        attributes = {
            "agent.id": self.agent_id,
            "task.type": task["type"]
        }

        try:
            result = await self._execute(task)
            task_counter.add(1, {**attributes, "status": "success"})
            return result

        except Exception as e:
            task_counter.add(1, {**attributes, "status": "error", "error.type": type(e).__name__})
            raise

        finally:
            duration_ms = (time.time() - start_time) * 1000
            task_duration.record(duration_ms, attributes)
```

### Key Metric Patterns

```python
# Rate metrics: requests/second
request_counter = meter.create_counter("mas.requests.total")

# Latency metrics: response time distribution
latency_histogram = meter.create_histogram(
    "mas.request.latency",
    unit="ms"
)

# Error metrics: error rates
error_counter = meter.create_counter("mas.errors.total")

# Saturation metrics: resource utilization
def get_queue_depth():
    return task_queue.qsize()

meter.create_observable_gauge(
    "mas.queue.depth",
    callbacks=[lambda options: [Observation(get_queue_depth())]]
)

# Business metrics
conversation_turns = meter.create_histogram(
    "mas.conversation.turns",
    description="Number of turns per conversation"
)

agent_handoffs = meter.create_counter(
    "mas.agent.handoffs.total",
    description="Number of agent handoffs"
)
```

## Structured Logging

### Log Format

```python
import structlog
from opentelemetry import trace

structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        structlog.processors.UnicodeDecoder(),
        structlog.processors.JSONRenderer()
    ],
    wrapper_class=structlog.stdlib.BoundLogger,
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
)

def get_trace_context():
    """Get current trace context for log correlation"""
    span = trace.get_current_span()
    ctx = span.get_span_context()
    return {
        "trace_id": format(ctx.trace_id, '032x'),
        "span_id": format(ctx.span_id, '016x')
    }

class AgentLogger:
    def __init__(self, agent_id: str):
        self.logger = structlog.get_logger().bind(
            agent_id=agent_id,
            service="mas-agent"
        )

    def info(self, event: str, **kwargs):
        self.logger.info(event, **get_trace_context(), **kwargs)

    def error(self, event: str, **kwargs):
        self.logger.error(event, **get_trace_context(), **kwargs)

    def warning(self, event: str, **kwargs):
        self.logger.warning(event, **get_trace_context(), **kwargs)

# Usage
logger = AgentLogger("agent-001")

async def process_task(task: dict):
    logger.info(
        "task_started",
        task_id=task["id"],
        task_type=task["type"]
    )

    try:
        result = await execute(task)
        logger.info(
            "task_completed",
            task_id=task["id"],
            result_size=len(str(result))
        )
        return result
    except Exception as e:
        logger.error(
            "task_failed",
            task_id=task["id"],
            error=str(e),
            error_type=type(e).__name__
        )
        raise
```

### Log Output Example

```json
{
  "timestamp": "2024-01-15T10:30:45.123Z",
  "level": "info",
  "event": "task_started",
  "service": "mas-agent",
  "agent_id": "agent-001",
  "task_id": "task-12345",
  "task_type": "research",
  "trace_id": "abc123def456...",
  "span_id": "1234567890abcdef"
}
```

## Correlation

### Linking Traces, Metrics, and Logs

```python
from opentelemetry import trace

class CorrelatedObservability:
    def __init__(self, service_name: str):
        self.tracer = trace.get_tracer(service_name)
        self.meter = metrics.get_meter(service_name)
        self.logger = structlog.get_logger().bind(service=service_name)

    async def execute_with_observability(self, operation: str, func, *args, **kwargs):
        with self.tracer.start_as_current_span(operation) as span:
            span_context = span.get_span_context()
            trace_id = format(span_context.trace_id, '032x')
            span_id = format(span_context.span_id, '016x')

            # Bind trace context to logger
            log = self.logger.bind(
                trace_id=trace_id,
                span_id=span_id,
                operation=operation
            )

            start_time = time.time()
            log.info("operation_started")

            try:
                result = await func(*args, **kwargs)

                # Record success metrics with trace exemplar
                self.meter.create_counter(f"{operation}.success").add(
                    1,
                    {"trace_id": trace_id}
                )

                log.info("operation_completed")
                return result

            except Exception as e:
                span.record_exception(e)
                span.set_status(trace.Status(trace.StatusCode.ERROR, str(e)))

                self.meter.create_counter(f"{operation}.error").add(
                    1,
                    {"error_type": type(e).__name__, "trace_id": trace_id}
                )

                log.error("operation_failed", error=str(e))
                raise

            finally:
                duration = (time.time() - start_time) * 1000
                self.meter.create_histogram(f"{operation}.duration").record(
                    duration,
                    {"trace_id": trace_id}
                )
```

## Summary

| Pillar | Purpose | Tools | Key Patterns |
|--------|---------|-------|--------------|
| Traces | Request flow | Tempo, Jaeger | Context propagation, Span hierarchy |
| Metrics | Performance | Prometheus | RED metrics, Histograms |
| Logs | Context | Loki | Structured, Correlated |
