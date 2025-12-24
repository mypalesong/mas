---
sidebar_position: 4
title: Trace Analysis
description: Analyzing distributed traces in MAS
---

# Trace Analysis

## Key Metrics

```python
# Extract metrics from traces
def analyze_agent_trace(trace_data):
    metrics = {
        "total_duration_ms": trace_data["duration"],
        "span_count": len(trace_data["spans"]),
        "llm_calls": 0,
        "llm_tokens": 0,
        "tool_executions": 0,
        "errors": 0
    }

    for span in trace_data["spans"]:
        if span["name"].startswith("llm."):
            metrics["llm_calls"] += 1
            metrics["llm_tokens"] += span.get("attributes", {}).get("llm.total_tokens", 0)

        if span["name"].startswith("tool."):
            metrics["tool_executions"] += 1

        if span.get("status", {}).get("code") == "ERROR":
            metrics["errors"] += 1

    return metrics
```

## Common Patterns

### Bottleneck Detection

```python
def find_bottlenecks(trace_data, threshold_ms=100):
    bottlenecks = []
    for span in trace_data["spans"]:
        duration = span["end_time"] - span["start_time"]
        if duration > threshold_ms:
            bottlenecks.append({
                "span_name": span["name"],
                "duration_ms": duration,
                "attributes": span.get("attributes", {})
            })
    return sorted(bottlenecks, key=lambda x: x["duration_ms"], reverse=True)
```

### Error Analysis

```python
def analyze_errors(trace_data):
    errors = []
    for span in trace_data["spans"]:
        if span.get("status", {}).get("code") == "ERROR":
            errors.append({
                "span_name": span["name"],
                "error_message": span.get("status", {}).get("message"),
                "exception": span.get("events", [{}])[0].get("attributes", {}).get("exception.message")
            })
    return errors
```

## Summary

| Analysis Type | Purpose | Action |
|---------------|---------|--------|
| Duration | Performance | Optimize slow spans |
| Errors | Reliability | Fix failures |
| Token usage | Cost | Reduce LLM calls |
