---
sidebar_position: 2
title: Error Handling
description: Error handling strategies for MAS
---

# Error Handling

## Retry Strategies

```python
from tenacity import retry, stop_after_attempt, wait_exponential

class LLMClient:
    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=10)
    )
    async def invoke(self, messages: list):
        return await self._call_llm(messages)
```

## Circuit Breaker

```python
from circuitbreaker import circuit

class ExternalService:
    @circuit(failure_threshold=5, recovery_timeout=30)
    async def call(self, data: dict):
        return await self._external_call(data)
```

## Graceful Degradation

```python
class ResearchAgent:
    async def search(self, query: str) -> List[Finding]:
        try:
            return await self.primary_search(query)
        except ServiceUnavailable:
            # Fallback to cached results
            return await self.cached_search(query)
        except Exception:
            # Return empty with warning
            logger.warning("Search failed, returning empty")
            return []
```

## Error Classification

```python
class AgentError(Exception):
    """Base agent error"""
    pass

class RetryableError(AgentError):
    """Can be retried"""
    pass

class FatalError(AgentError):
    """Cannot recover"""
    pass

class RateLimitError(RetryableError):
    """Rate limited, wait and retry"""
    pass
```

## Summary

| Strategy | Use Case |
|----------|----------|
| Retry | Transient failures |
| Circuit Breaker | Service protection |
| Fallback | Graceful degradation |
| Classification | Appropriate handling |
