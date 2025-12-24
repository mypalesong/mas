---
sidebar_position: 1
title: Tracing Concepts
description: Distributed tracing fundamentals for MAS
---

# Tracing Concepts

## Core Concepts

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Trace Structure                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   Trace ID: abc123                                                          │
│   ═══════════════════════════════════════════════════════════════════════   │
│                                                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │ Span: workflow.execute (root)                          [0ms - 500ms]│   │
│   │ Span ID: span-001                                                   │   │
│   │                                                                     │   │
│   │   ┌────────────────────────────────────────────────────────────┐   │   │
│   │   │ Span: agent.research.execute              [10ms - 200ms]   │   │   │
│   │   │ Parent: span-001                                           │   │   │
│   │   │                                                            │   │   │
│   │   │   ┌─────────────────────────────────────────────────────┐ │   │   │
│   │   │   │ Span: llm.invoke                    [20ms - 150ms]  │ │   │   │
│   │   │   │ Attributes: model=gpt-4, tokens=1500                │ │   │   │
│   │   │   └─────────────────────────────────────────────────────┘ │   │   │
│   │   └────────────────────────────────────────────────────────────┘   │   │
│   │                                                                     │   │
│   │   ┌────────────────────────────────────────────────────────────┐   │   │
│   │   │ Span: agent.analysis.execute              [210ms - 480ms]  │   │   │
│   │   │ Parent: span-001                                           │   │   │
│   │   └────────────────────────────────────────────────────────────┘   │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Span Types

```python
from opentelemetry.trace import SpanKind

# INTERNAL - Default, internal operation
with tracer.start_as_current_span("process", kind=SpanKind.INTERNAL):
    pass

# SERVER - Incoming request handler
with tracer.start_as_current_span("handle_request", kind=SpanKind.SERVER):
    pass

# CLIENT - Outgoing request
with tracer.start_as_current_span("call_api", kind=SpanKind.CLIENT):
    pass

# PRODUCER - Message producer
with tracer.start_as_current_span("send_message", kind=SpanKind.PRODUCER):
    pass

# CONSUMER - Message consumer
with tracer.start_as_current_span("receive_message", kind=SpanKind.CONSUMER):
    pass
```

## Context Propagation

```python
from opentelemetry.propagate import inject, extract

# Inject trace context into message
headers = {}
inject(headers)
message = {"content": "data", "headers": headers}

# Extract and continue trace
ctx = extract(message["headers"])
with tracer.start_as_current_span("process", context=ctx):
    pass
```

## Summary

| Concept | Description |
|---------|-------------|
| Trace | End-to-end request flow |
| Span | Single operation unit |
| Context | Trace propagation data |
| Attributes | Span metadata |
