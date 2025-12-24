---
sidebar_position: 4
title: Performance
description: Performance optimization for MAS
---

# Performance Optimization

## Parallel Execution

```python
import asyncio

class ParallelAgent:
    async def process_batch(self, items: List[str]) -> List[Result]:
        # Execute in parallel
        tasks = [self.process_item(item) for item in items]
        return await asyncio.gather(*tasks)

    async def process_item(self, item: str) -> Result:
        # Individual processing
        pass
```

## Caching

```python
from functools import lru_cache
import redis.asyncio as redis

class CachedLLMClient:
    def __init__(self):
        self.redis = redis.Redis()

    async def invoke(self, prompt: str) -> str:
        # Check cache
        cache_key = hashlib.md5(prompt.encode()).hexdigest()
        cached = await self.redis.get(cache_key)
        if cached:
            return cached.decode()

        # Call LLM
        result = await self._call_llm(prompt)

        # Cache result
        await self.redis.setex(cache_key, 3600, result)
        return result
```

## Connection Pooling

```python
from neo4j import AsyncGraphDatabase

class Neo4jPool:
    def __init__(self, uri: str, auth: tuple):
        self.driver = AsyncGraphDatabase.driver(
            uri,
            auth=auth,
            max_connection_pool_size=50,
            connection_acquisition_timeout=30
        )

    async def query(self, cypher: str, params: dict = None):
        async with self.driver.session() as session:
            return await session.run(cypher, params)
```

## Batch Processing

```python
class BatchProcessor:
    def __init__(self, batch_size: int = 10):
        self.batch_size = batch_size
        self.buffer = []

    async def add(self, item):
        self.buffer.append(item)
        if len(self.buffer) >= self.batch_size:
            await self.flush()

    async def flush(self):
        if self.buffer:
            await self._process_batch(self.buffer)
            self.buffer = []
```

## Token Optimization

```python
class TokenOptimizer:
    def __init__(self, max_tokens: int = 4000):
        self.max_tokens = max_tokens

    def optimize_context(self, messages: List[dict]) -> List[dict]:
        # Keep only essential messages
        total_tokens = 0
        optimized = []

        for msg in reversed(messages):
            tokens = self._count_tokens(msg["content"])
            if total_tokens + tokens <= self.max_tokens:
                optimized.insert(0, msg)
                total_tokens += tokens
            else:
                break

        return optimized
```

## Summary

| Technique | Impact | Complexity |
|-----------|--------|------------|
| Parallel Execution | High | Low |
| Caching | High | Medium |
| Connection Pooling | Medium | Low |
| Batch Processing | Medium | Medium |
| Token Optimization | High | Medium |
