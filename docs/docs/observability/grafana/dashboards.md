---
sidebar_position: 1
title: Dashboards
description: Grafana dashboards for MAS monitoring
---

# Grafana Dashboards

## Docker Setup

```yaml
services:
  grafana:
    image: grafana/grafana:10.2.3
    ports:
      - "3000:3000"
    environment:
      - GF_AUTH_ANONYMOUS_ENABLED=true
      - GF_AUTH_ANONYMOUS_ORG_ROLE=Admin
    volumes:
      - grafana-data:/var/lib/grafana
      - ./config/grafana/provisioning:/etc/grafana/provisioning
      - ./config/grafana/dashboards:/var/lib/grafana/dashboards

volumes:
  grafana-data:
```

## Data Sources

```yaml
# provisioning/datasources/datasources.yaml
apiVersion: 1

datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090

  - name: Loki
    type: loki
    access: proxy
    url: http://loki:3100

  - name: Tempo
    type: tempo
    access: proxy
    url: http://tempo:3200
    jsonData:
      tracesToLogs:
        datasourceUid: loki
        filterByTraceID: true
```

## Agent Overview Dashboard

```json
{
  "title": "MAS Agent Overview",
  "panels": [
    {
      "title": "Active Agents",
      "type": "stat",
      "targets": [{
        "expr": "count(agent_status{status='active'})"
      }]
    },
    {
      "title": "Tasks Completed (1h)",
      "type": "stat",
      "targets": [{
        "expr": "sum(increase(agent_tasks_total{status='completed'}[1h]))"
      }]
    },
    {
      "title": "Task Duration",
      "type": "timeseries",
      "targets": [{
        "expr": "histogram_quantile(0.95, rate(agent_task_duration_bucket[5m]))"
      }]
    },
    {
      "title": "LLM Token Usage",
      "type": "timeseries",
      "targets": [{
        "expr": "sum by (model) (rate(llm_tokens_total[5m]))"
      }]
    }
  ]
}
```

## Access

Open http://localhost:3000 to access Grafana dashboards.

## Summary

| Dashboard | Purpose |
|-----------|---------|
| Agent Overview | System health |
| Task Analytics | Performance |
| LLM Usage | Cost tracking |
