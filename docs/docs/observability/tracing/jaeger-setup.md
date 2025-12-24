---
sidebar_position: 2
title: Jaeger Setup
description: Setting up Jaeger for distributed tracing
---

# Jaeger Setup

## Docker Compose

```yaml
services:
  jaeger:
    image: jaegertracing/all-in-one:1.53
    ports:
      - "6831:6831/udp"   # Thrift compact
      - "6832:6832/udp"   # Thrift binary
      - "16686:16686"     # Web UI
      - "14268:14268"     # HTTP collector
      - "4317:4317"       # OTLP gRPC
      - "4318:4318"       # OTLP HTTP
    environment:
      - COLLECTOR_OTLP_ENABLED=true
```

## Python Configuration

```python
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource

def setup_jaeger_tracing(service_name: str):
    resource = Resource.create({"service.name": service_name})

    provider = TracerProvider(resource=resource)
    provider.add_span_processor(
        BatchSpanProcessor(
            OTLPSpanExporter(endpoint="localhost:4317", insecure=True)
        )
    )
    trace.set_tracer_provider(provider)

    return trace.get_tracer(service_name)

tracer = setup_jaeger_tracing("mas-agents")
```

## Accessing UI

Open http://localhost:16686 to view traces.

## Summary

| Port | Protocol | Purpose |
|------|----------|---------|
| 4317 | OTLP gRPC | Trace ingestion |
| 16686 | HTTP | Web UI |
