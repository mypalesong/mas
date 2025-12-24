---
sidebar_position: 1
title: Loki Architecture
description: Grafana Loki for log aggregation
---

# Loki Architecture

## Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Loki Architecture                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌────────────────────────────────────────────────────────────────────┐   │
│   │                          Agents                                     │   │
│   │   ┌─────────┐   ┌─────────┐   ┌─────────┐   ┌─────────┐          │   │
│   │   │ Agent A │   │ Agent B │   │ Agent C │   │ Agent D │          │   │
│   │   └────┬────┘   └────┬────┘   └────┬────┘   └────┬────┘          │   │
│   └────────┼─────────────┼─────────────┼─────────────┼───────────────┘   │
│            │             │             │             │                     │
│            └─────────────┴──────┬──────┴─────────────┘                     │
│                                 │                                          │
│   ┌─────────────────────────────▼────────────────────────────────────────┐ │
│   │                      OTEL Collector                                   │ │
│   │                      (Log Pipeline)                                   │ │
│   └─────────────────────────────┬────────────────────────────────────────┘ │
│                                 │                                          │
│   ┌─────────────────────────────▼────────────────────────────────────────┐ │
│   │                           Loki                                        │ │
│   │                                                                       │ │
│   │   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐             │ │
│   │   │ Distributor │───►│  Ingester   │───►│   Storage   │             │ │
│   │   └─────────────┘    └─────────────┘    └─────────────┘             │ │
│   │                                                                       │ │
│   │   ┌─────────────┐    ┌─────────────┐                                │ │
│   │   │   Querier   │◄───│Query Frontend│                                │ │
│   │   └─────────────┘    └─────────────┘                                │ │
│   └───────────────────────────────────────────────────────────────────────┘ │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Docker Compose

```yaml
services:
  loki:
    image: grafana/loki:2.9.3
    ports:
      - "3100:3100"
    command: -config.file=/etc/loki/local-config.yaml
    volumes:
      - ./config/loki-config.yaml:/etc/loki/local-config.yaml
      - loki-data:/loki

volumes:
  loki-data:
```

## Loki Configuration

```yaml
# loki-config.yaml
auth_enabled: false

server:
  http_listen_port: 3100

common:
  path_prefix: /loki
  storage:
    filesystem:
      chunks_directory: /loki/chunks
      rules_directory: /loki/rules
  replication_factor: 1
  ring:
    kvstore:
      store: inmemory

schema_config:
  configs:
    - from: 2020-10-24
      store: boltdb-shipper
      object_store: filesystem
      schema: v11
      index:
        prefix: index_
        period: 24h

limits_config:
  retention_period: 168h  # 7 days

ruler:
  alertmanager_url: http://alertmanager:9093
```

## LogQL Queries

```logql
# Find all agent errors
{service="mas-agents"} |= "error"

# Parse JSON logs and filter
{agent_type="research"} | json | level="error"

# Count errors by agent
sum by (agent_id) (count_over_time({service="mas-agents"} |= "error" [5m]))

# Trace correlation
{service="mas-agents"} |= "trace_id=abc123"
```

## Summary

| Component | Purpose |
|-----------|---------|
| Distributor | Receives logs |
| Ingester | Writes to storage |
| Querier | Executes queries |
| Storage | Persists logs |
