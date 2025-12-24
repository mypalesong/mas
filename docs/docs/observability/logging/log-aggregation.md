---
sidebar_position: 2
title: Log Aggregation
description: Centralized log collection for MAS
---

# Log Aggregation

## Collection Pipeline

```yaml
# OTEL Collector log pipeline
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317

processors:
  batch:
    timeout: 1s

  attributes:
    actions:
      - key: service.namespace
        value: mas
        action: upsert

exporters:
  loki:
    endpoint: http://loki:3100/loki/api/v1/push
    labels:
      attributes:
        service.name: "service"
        agent.id: "agent_id"
        agent.type: "agent_type"

service:
  pipelines:
    logs:
      receivers: [otlp]
      processors: [batch, attributes]
      exporters: [loki]
```

## Python Logging Setup

```python
import logging
import structlog
from opentelemetry._logs import set_logger_provider
from opentelemetry.sdk._logs import LoggerProvider, LoggingHandler
from opentelemetry.sdk._logs.export import BatchLogRecordProcessor
from opentelemetry.exporter.otlp.proto.grpc._log_exporter import OTLPLogExporter

def setup_logging(service_name: str):
    # OTEL Logger Provider
    logger_provider = LoggerProvider()
    logger_provider.add_log_record_processor(
        BatchLogRecordProcessor(OTLPLogExporter(endpoint="localhost:4317", insecure=True))
    )
    set_logger_provider(logger_provider)

    # Add OTEL handler to Python logging
    handler = LoggingHandler(logger_provider=logger_provider)
    logging.getLogger().addHandler(handler)
    logging.getLogger().setLevel(logging.INFO)

    # Configure structlog
    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.JSONRenderer()
        ],
        wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
        logger_factory=structlog.PrintLoggerFactory(),
    )

    return structlog.get_logger(service_name)

# Usage
logger = setup_logging("research-agent")
logger.info("agent.started", agent_id="agent-001", agent_type="research")
```

## Log Correlation

```python
from opentelemetry import trace

def log_with_trace_context(logger, message: str, **kwargs):
    span = trace.get_current_span()
    ctx = span.get_span_context()

    logger.info(
        message,
        trace_id=format(ctx.trace_id, '032x'),
        span_id=format(ctx.span_id, '016x'),
        **kwargs
    )
```

## Summary

| Component | Purpose |
|-----------|---------|
| OTEL Collector | Collection |
| Loki | Storage |
| Grafana | Visualization |
