---
sidebar_position: 2
title: Alerting
description: Setting up alerts for MAS monitoring
---

# Alerting

## Prometheus Alert Rules

```yaml
# prometheus-rules.yaml
groups:
  - name: mas-agents
    rules:
      - alert: AgentHighErrorRate
        expr: rate(agent_tasks_total{status="failed"}[5m]) / rate(agent_tasks_total[5m]) > 0.1
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "High error rate for agent {{ $labels.agent_id }}"

      - alert: AgentDown
        expr: up{job="mas-agents"} == 0
        for: 1m
        labels:
          severity: critical
        annotations:
          summary: "Agent {{ $labels.instance }} is down"

      - alert: HighTokenUsage
        expr: sum(rate(llm_tokens_total[1h])) > 100000
        for: 10m
        labels:
          severity: warning
        annotations:
          summary: "High LLM token usage detected"

      - alert: TaskQueueBacklog
        expr: task_queue_length > 100
        for: 5m
        labels:
          severity: warning
        annotations:
          summary: "Task queue backlog growing"
```

## Grafana Alert Configuration

```yaml
# provisioning/alerting/alerting.yaml
apiVersion: 1

groups:
  - name: MAS Alerts
    folder: MAS
    interval: 1m
    rules:
      - uid: agent-error-rate
        title: Agent Error Rate High
        condition: C
        data:
          - refId: A
            datasourceUid: prometheus
            model:
              expr: rate(agent_tasks_total{status="failed"}[5m])

        execErrState: Alerting
        noDataState: NoData

contactPoints:
  - name: slack-notifications
    receivers:
      - uid: slack
        type: slack
        settings:
          url: ${SLACK_WEBHOOK_URL}
          channel: "#mas-alerts"
```

## Summary

| Alert | Condition | Severity |
|-------|-----------|----------|
| High Error Rate | >10% failures | Warning |
| Agent Down | Instance unavailable | Critical |
| Token Usage | >100k tokens/hour | Warning |
