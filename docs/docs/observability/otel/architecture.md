---
sidebar_position: 1
title: OTEL Architecture
description: OpenTelemetry architecture for multi-agent systems
---

# OpenTelemetry Architecture

## Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    OpenTelemetry Architecture                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌───────────────────────────────────────────────────────────────────┐    │
│   │                         Agent Applications                         │    │
│   │                                                                    │    │
│   │   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐         │    │
│   │   │  Agent  │   │  Agent  │   │  Agent  │   │  Agent  │         │    │
│   │   │    A    │   │    B    │   │    C    │   │    D    │         │    │
│   │   └────┬────┘   └────┬────┘   └────┬────┘   └────┬────┘         │    │
│   │        │             │             │             │               │    │
│   │        └─────────────┴─────────────┴─────────────┘               │    │
│   │                          │                                        │    │
│   │                   OTEL SDK                                        │    │
│   │        ┌─────────────────┴─────────────────┐                     │    │
│   │        │                                   │                      │    │
│   │   ┌────▼────┐  ┌────────┐  ┌────────┐     │                      │    │
│   │   │ Tracer  │  │ Meter  │  │ Logger │     │                      │    │
│   │   └────┬────┘  └────┬───┘  └────┬───┘     │                      │    │
│   └────────┼────────────┼──────────┼──────────┘                      │    │
│            │            │          │                                  │    │
│            └────────────┼──────────┘                                  │    │
│                         │                                             │    │
│   ┌─────────────────────▼─────────────────────────────────────────┐  │    │
│   │                    OTEL Collector                              │  │    │
│   │                                                                │  │    │
│   │   ┌──────────┐    ┌──────────┐    ┌──────────┐               │  │    │
│   │   │Receivers │───►│Processors│───►│Exporters │               │  │    │
│   │   └──────────┘    └──────────┘    └──────────┘               │  │    │
│   └────────────────────────┬────────────────────────────────────┘  │    │
│                            │                                        │    │
│            ┌───────────────┼───────────────┐                        │    │
│            │               │               │                         │    │
│            ▼               ▼               ▼                         │    │
│       ┌────────┐      ┌────────┐      ┌────────┐                    │    │
│       │ Tempo  │      │  Loki  │      │Prometheus│                   │    │
│       │(Traces)│      │ (Logs) │      │(Metrics) │                   │    │
│       └────────┘      └────────┘      └────────┘                    │    │
│                                                                      │    │
└──────────────────────────────────────────────────────────────────────────┘
```

## Components

### SDK Components

```python
from opentelemetry import trace, metrics, _logs
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk._logs import LoggerProvider
from opentelemetry.sdk.resources import Resource

# Create shared resource
resource = Resource.create({
    "service.name": "mas-agents",
    "service.version": "1.0.0",
    "deployment.environment": "production"
})

# Initialize providers
trace_provider = TracerProvider(resource=resource)
meter_provider = MeterProvider(resource=resource)
logger_provider = LoggerProvider(resource=resource)

# Set global providers
trace.set_tracer_provider(trace_provider)
metrics.set_meter_provider(meter_provider)
_logs.set_logger_provider(logger_provider)
```

### Collector Configuration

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

  memory_limiter:
    check_interval: 1s
    limit_mib: 1000

  attributes:
    actions:
      - key: environment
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
      processors: [memory_limiter, batch, attributes]
      exporters: [otlp/tempo]

    metrics:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [prometheus]

    logs:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [loki]
```

## Context Propagation

### W3C Trace Context

```python
from opentelemetry.propagate import inject, extract
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator

propagator = TraceContextTextMapPropagator()

# Inject context into headers
def inject_context(headers: dict):
    inject(headers)
    return headers

# Extract context from headers
def extract_context(headers: dict):
    return extract(headers)

# Usage in agent communication
class AgentMessage:
    def __init__(self, content: str, trace_headers: dict = None):
        self.content = content
        self.trace_headers = trace_headers or {}

    def with_trace_context(self):
        """Inject current trace context"""
        inject(self.trace_headers)
        return self

# Sending agent
message = AgentMessage("task data").with_trace_context()
await send_to_agent(message)

# Receiving agent
ctx = extract_context(message.trace_headers)
with tracer.start_as_current_span("process_message", context=ctx):
    process(message)
```

## Python Setup

```python
from opentelemetry import trace, metrics
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
from opentelemetry.sdk.resources import Resource

def setup_telemetry(service_name: str, otlp_endpoint: str = "localhost:4317"):
    # Resource with service info
    resource = Resource.create({
        "service.name": service_name,
        "service.namespace": "mas",
        "telemetry.sdk.language": "python"
    })

    # Traces
    trace_provider = TracerProvider(resource=resource)
    trace_provider.add_span_processor(
        BatchSpanProcessor(OTLPSpanExporter(endpoint=otlp_endpoint, insecure=True))
    )
    trace.set_tracer_provider(trace_provider)

    # Metrics
    metric_reader = PeriodicExportingMetricReader(
        OTLPMetricExporter(endpoint=otlp_endpoint, insecure=True),
        export_interval_millis=60000
    )
    meter_provider = MeterProvider(resource=resource, metric_readers=[metric_reader])
    metrics.set_meter_provider(meter_provider)

    return trace.get_tracer(service_name), metrics.get_meter(service_name)

# Usage
tracer, meter = setup_telemetry("research-agent")
```

## Summary

| Component | Purpose | Protocol |
|-----------|---------|----------|
| SDK | Instrumentation | Native |
| Collector | Processing | OTLP |
| Exporter | Backend delivery | OTLP/HTTP |
