---
sidebar_position: 1
title: Observability Overview
description: Comprehensive observability for Multi-Agent Systems
---

# Observability Overview

## Why Observability Matters for MAS

Multi-Agent Systems present unique observability challenges:
- **Distributed execution** across multiple agents
- **Complex interactions** between agents
- **Non-deterministic behavior** from LLM-based decisions
- **Long-running workflows** spanning minutes to hours

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    MAS Observability Stack                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                        Applications                                  │   │
│  │                                                                      │   │
│  │   Agent A        Agent B        Agent C        Orchestrator         │   │
│  │      │              │              │              │                 │   │
│  │      └──────────────┴──────────────┴──────────────┘                 │   │
│  │                            │                                         │   │
│  │              OpenTelemetry Instrumentation                          │   │
│  │                            │                                         │   │
│  └────────────────────────────┼─────────────────────────────────────────┘   │
│                               │                                              │
│                               ▼                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                    OTEL Collector                                    │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │   │
│  │  │   Traces    │  │   Metrics   │  │    Logs     │                 │   │
│  │  │  Receiver   │  │  Receiver   │  │  Receiver   │                 │   │
│  │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘                 │   │
│  │         │                │                │                         │   │
│  │         │     Processors (batch, filter, transform)                 │   │
│  │         │                │                │                         │   │
│  │  ┌──────┴──────┐  ┌──────┴──────┐  ┌──────┴──────┐                 │   │
│  │  │   Traces    │  │   Metrics   │  │    Logs     │                 │   │
│  │  │  Exporter   │  │  Exporter   │  │  Exporter   │                 │   │
│  │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘                 │   │
│  └─────────┼────────────────┼────────────────┼──────────────────────────┘   │
│            │                │                │                              │
│            ▼                ▼                ▼                              │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐                       │
│  │   Tempo     │   │ Prometheus  │   │    Loki     │                       │
│  │  (Traces)   │   │  (Metrics)  │   │   (Logs)    │                       │
│  └──────┬──────┘   └──────┬──────┘   └──────┬──────┘                       │
│         │                 │                 │                              │
│         └─────────────────┴─────────────────┘                              │
│                           │                                                 │
│                           ▼                                                 │
│                    ┌─────────────┐                                         │
│                    │   Grafana   │                                         │
│                    │ (Dashboard) │                                         │
│                    └─────────────┘                                         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Three Pillars of Observability

### 1. Traces
Track requests across agent boundaries.

```python
from opentelemetry import trace
from opentelemetry.trace import Status, StatusCode

tracer = trace.get_tracer("mas.agent")

async def process_task(task: dict):
    with tracer.start_as_current_span(
        "agent.process_task",
        attributes={
            "agent.id": agent_id,
            "task.type": task["type"],
            "task.id": task["id"]
        }
    ) as span:
        try:
            result = await execute_task(task)
            span.set_status(Status(StatusCode.OK))
            span.set_attribute("task.result_size", len(str(result)))
            return result
        except Exception as e:
            span.set_status(Status(StatusCode.ERROR, str(e)))
            span.record_exception(e)
            raise
```

### 2. Metrics
Measure system performance and behavior.

```python
from opentelemetry import metrics

meter = metrics.get_meter("mas.agent")

# Counters
tasks_processed = meter.create_counter(
    "mas.tasks.processed",
    description="Number of tasks processed"
)

# Histograms
task_duration = meter.create_histogram(
    "mas.tasks.duration",
    description="Task processing duration",
    unit="ms"
)

# Gauges
active_agents = meter.create_up_down_counter(
    "mas.agents.active",
    description="Number of active agents"
)

async def process_task(task: dict):
    start = time.time()
    try:
        result = await execute_task(task)
        tasks_processed.add(1, {"status": "success", "agent": agent_id})
        return result
    except Exception as e:
        tasks_processed.add(1, {"status": "error", "agent": agent_id})
        raise
    finally:
        duration_ms = (time.time() - start) * 1000
        task_duration.record(duration_ms, {"agent": agent_id})
```

### 3. Logs
Contextual information for debugging.

```python
import structlog
from opentelemetry import trace

logger = structlog.get_logger()

async def process_task(task: dict):
    # Get current trace context
    span = trace.get_current_span()
    trace_id = span.get_span_context().trace_id

    logger.info(
        "task_started",
        task_id=task["id"],
        task_type=task["type"],
        trace_id=format(trace_id, '032x')
    )

    try:
        result = await execute_task(task)
        logger.info(
            "task_completed",
            task_id=task["id"],
            result_size=len(str(result)),
            trace_id=format(trace_id, '032x')
        )
        return result
    except Exception as e:
        logger.error(
            "task_failed",
            task_id=task["id"],
            error=str(e),
            trace_id=format(trace_id, '032x')
        )
        raise
```

## Quick Start

### Docker Compose Setup

```yaml
version: '3.8'

services:
  otel-collector:
    image: otel/opentelemetry-collector-contrib:0.91.0
    command: ["--config=/etc/otel-collector-config.yaml"]
    volumes:
      - ./otel-collector-config.yaml:/etc/otel-collector-config.yaml
    ports:
      - "4317:4317"   # OTLP gRPC
      - "4318:4318"   # OTLP HTTP
      - "8889:8889"   # Prometheus metrics

  tempo:
    image: grafana/tempo:2.3.1
    command: ["-config.file=/etc/tempo.yaml"]
    volumes:
      - ./tempo.yaml:/etc/tempo.yaml
      - tempo-data:/tmp/tempo
    ports:
      - "3200:3200"   # Tempo API
      - "14268:14268" # Jaeger ingest

  loki:
    image: grafana/loki:2.9.3
    command: ["-config.file=/etc/loki/local-config.yaml"]
    ports:
      - "3100:3100"

  prometheus:
    image: prom/prometheus:v2.48.0
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
    ports:
      - "9090:9090"

  grafana:
    image: grafana/grafana:10.2.3
    environment:
      - GF_AUTH_ANONYMOUS_ENABLED=true
      - GF_AUTH_ANONYMOUS_ORG_ROLE=Admin
    volumes:
      - ./grafana/provisioning:/etc/grafana/provisioning
    ports:
      - "3000:3000"
    depends_on:
      - tempo
      - loki
      - prometheus

volumes:
  tempo-data:
```

### OTEL Collector Configuration

```yaml
# otel-collector-config.yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  batch:
    timeout: 1s
    send_batch_size: 1024

  attributes:
    actions:
      - key: deployment.environment
        value: production
        action: upsert

exporters:
  otlp/tempo:
    endpoint: tempo:4317
    tls:
      insecure: true

  loki:
    endpoint: http://loki:3100/loki/api/v1/push

  prometheus:
    endpoint: 0.0.0.0:8889

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [batch, attributes]
      exporters: [otlp/tempo]

    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [prometheus]

    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [loki]
```

### Python Application Setup

```python
from opentelemetry import trace, metrics
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.resources import Resource
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader

def setup_observability():
    # Resource identifying this service
    resource = Resource.create({
        "service.name": "mas-agent",
        "service.version": "1.0.0",
        "deployment.environment": "production"
    })

    # Traces
    trace_provider = TracerProvider(resource=resource)
    trace_provider.add_span_processor(
        BatchSpanProcessor(OTLPSpanExporter(endpoint="localhost:4317"))
    )
    trace.set_tracer_provider(trace_provider)

    # Metrics
    metric_reader = PeriodicExportingMetricReader(
        OTLPMetricExporter(endpoint="localhost:4317"),
        export_interval_millis=10000
    )
    meter_provider = MeterProvider(
        resource=resource,
        metric_readers=[metric_reader]
    )
    metrics.set_meter_provider(meter_provider)

# Initialize at startup
setup_observability()
```

## Key Metrics for MAS

| Metric | Type | Description |
|--------|------|-------------|
| `mas.tasks.processed` | Counter | Total tasks processed |
| `mas.tasks.duration` | Histogram | Task processing time |
| `mas.agents.active` | Gauge | Currently active agents |
| `mas.llm.tokens` | Counter | LLM tokens consumed |
| `mas.llm.latency` | Histogram | LLM response latency |
| `mas.errors` | Counter | Errors by type |
| `mas.conversations.active` | Gauge | Active conversations |

## Next Steps

1. **[Three Pillars](./three-pillars)** - Deep dive into traces, metrics, logs
2. **[Agent Telemetry](./agent-telemetry)** - MAS-specific instrumentation
3. **[OpenTelemetry](./otel/architecture)** - OTEL configuration
4. **[Grafana Dashboards](./grafana/dashboards)** - Visualization
