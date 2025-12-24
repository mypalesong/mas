---
sidebar_position: 3
title: Activity Patterns
description: Patterns for implementing activities in Temporal workflows
---

# Activity Patterns

## Activity Fundamentals

### Basic Activity Structure

```python
from temporalio import activity
from dataclasses import dataclass
from typing import Optional

@dataclass
class AgentInput:
    task: str
    context: Optional[dict] = None
    config: Optional[dict] = None

@dataclass
class AgentOutput:
    result: str
    metadata: dict
    tokens_used: int

@activity.defn
async def agent_activity(input: AgentInput) -> AgentOutput:
    """Standard activity pattern for agent invocation"""
    activity.logger.info(f"Starting agent task: {input.task[:50]}...")

    try:
        # Initialize agent
        agent = create_agent(input.config)

        # Execute with heartbeat
        result = await agent.execute(input.task, input.context)

        return AgentOutput(
            result=result.content,
            metadata=result.metadata,
            tokens_used=result.tokens
        )

    except Exception as e:
        activity.logger.error(f"Agent failed: {e}")
        raise
```

### Heartbeats for Long-Running Activities

```python
import asyncio

@activity.defn
async def long_running_agent_activity(task: str) -> dict:
    """Activity with progress heartbeats"""

    agent = ResearchAgent()
    total_steps = 5
    results = []

    for step in range(total_steps):
        # Report progress
        activity.heartbeat({
            "step": step + 1,
            "total": total_steps,
            "status": f"Processing step {step + 1}"
        })

        # Execute step
        step_result = await agent.execute_step(task, step)
        results.append(step_result)

        # Check for cancellation
        if activity.is_cancelled():
            activity.logger.info("Activity cancelled, cleaning up")
            await agent.cleanup()
            raise asyncio.CancelledError()

    return {"results": results}
```

### Activity with Retry Details

```python
@activity.defn
async def retryable_activity(input: dict) -> dict:
    """Activity that provides retry context"""

    info = activity.info()

    # Log retry information
    if info.attempt > 1:
        activity.logger.warning(
            f"Retry attempt {info.attempt} "
            f"(previous failures: {info.attempt - 1})"
        )

    try:
        result = await external_api_call(input)
        return result

    except RateLimitError as e:
        # Provide hint for retry backoff
        activity.logger.info(f"Rate limited, retry after: {e.retry_after}s")
        raise

    except TransientError as e:
        # Allow retry
        activity.logger.warning(f"Transient error: {e}")
        raise

    except PermanentError as e:
        # Don't retry
        activity.logger.error(f"Permanent error: {e}")
        raise activity.NondeterministicError(str(e))
```

## Agent Integration Patterns

### LangGraph Activity

```python
from langgraph.graph import StateGraph
from typing import TypedDict

class AgentState(TypedDict):
    messages: list
    context: dict
    result: str

@activity.defn
async def langgraph_activity(input: dict) -> dict:
    """Run LangGraph workflow as activity"""

    # Build graph
    graph = StateGraph(AgentState)
    graph.add_node("process", process_node)
    graph.add_node("validate", validate_node)
    graph.add_edge("process", "validate")

    app = graph.compile()

    # Heartbeat before execution
    activity.heartbeat("Starting LangGraph execution")

    # Execute
    result = await app.ainvoke({
        "messages": input.get("messages", []),
        "context": input.get("context", {}),
        "result": ""
    })

    return {
        "result": result["result"],
        "messages": result["messages"]
    }
```

### AutoGen Activity

```python
import autogen

@activity.defn
async def autogen_group_activity(task: dict) -> dict:
    """Run AutoGen group chat as activity"""

    # Create agents
    agents = [
        autogen.AssistantAgent(
            name=agent["name"],
            system_message=agent["system_message"],
            llm_config=llm_config
        )
        for agent in task["agents"]
    ]

    user_proxy = autogen.UserProxyAgent(
        name="Executor",
        human_input_mode="NEVER",
        max_consecutive_auto_reply=10
    )

    # Create group chat
    group_chat = autogen.GroupChat(
        agents=[user_proxy] + agents,
        messages=[],
        max_round=task.get("max_rounds", 10)
    )

    manager = autogen.GroupChatManager(
        groupchat=group_chat,
        llm_config=llm_config
    )

    # Heartbeat during execution
    activity.heartbeat("Starting AutoGen group chat")

    # Execute
    await user_proxy.a_initiate_chat(
        manager,
        message=task["message"]
    )

    return {
        "messages": [m for m in group_chat.messages],
        "final_response": group_chat.messages[-1]["content"] if group_chat.messages else ""
    }
```

### Streaming Activity

```python
@activity.defn
async def streaming_agent_activity(prompt: str) -> dict:
    """Activity that streams agent output with heartbeats"""

    agent = StreamingAgent(model="gpt-4")
    chunks = []
    token_count = 0

    async for chunk in agent.stream(prompt):
        chunks.append(chunk)
        token_count += len(chunk.split())

        # Heartbeat with progress
        if token_count % 100 == 0:
            activity.heartbeat({
                "tokens_generated": token_count,
                "preview": "".join(chunks)[-200:]
            })

    full_response = "".join(chunks)

    return {
        "response": full_response,
        "token_count": token_count
    }
```

## Resource Management

### Connection Pooling

```python
from contextlib import asynccontextmanager
import asyncpg

class ActivityResources:
    """Shared resources for activities"""
    _pool: Optional[asyncpg.Pool] = None
    _redis: Optional[Redis] = None

    @classmethod
    async def get_db_pool(cls) -> asyncpg.Pool:
        if cls._pool is None:
            cls._pool = await asyncpg.create_pool(
                "postgresql://user:pass@localhost/db",
                min_size=5,
                max_size=20
            )
        return cls._pool

    @classmethod
    async def get_redis(cls) -> Redis:
        if cls._redis is None:
            cls._redis = await aioredis.from_url("redis://localhost")
        return cls._redis

@activity.defn
async def db_activity(query: str) -> list:
    """Activity using connection pool"""
    pool = await ActivityResources.get_db_pool()

    async with pool.acquire() as conn:
        result = await conn.fetch(query)
        return [dict(row) for row in result]
```

### Rate Limiting

```python
from asyncio import Semaphore
from datetime import datetime, timedelta

class RateLimiter:
    def __init__(self, max_per_minute: int):
        self.max_per_minute = max_per_minute
        self.semaphore = Semaphore(max_per_minute)
        self.calls = []

    async def acquire(self):
        now = datetime.now()
        # Remove old calls
        self.calls = [c for c in self.calls if now - c < timedelta(minutes=1)]

        if len(self.calls) >= self.max_per_minute:
            # Wait for oldest to expire
            wait_time = (self.calls[0] + timedelta(minutes=1) - now).total_seconds()
            await asyncio.sleep(max(0, wait_time))

        self.calls.append(now)

# Global rate limiter
llm_limiter = RateLimiter(max_per_minute=60)

@activity.defn
async def rate_limited_activity(prompt: str) -> str:
    """Activity with rate limiting"""
    await llm_limiter.acquire()

    activity.heartbeat("Acquired rate limit slot")

    response = await llm.generate(prompt)
    return response
```

### Caching

```python
import hashlib
import json

@activity.defn
async def cached_activity(input: dict) -> dict:
    """Activity with caching"""
    redis = await ActivityResources.get_redis()

    # Generate cache key
    cache_key = f"activity:{hashlib.md5(json.dumps(input, sort_keys=True).encode()).hexdigest()}"

    # Check cache
    cached = await redis.get(cache_key)
    if cached:
        activity.logger.info("Cache hit")
        return json.loads(cached)

    # Execute
    activity.heartbeat("Cache miss, executing")
    result = await expensive_operation(input)

    # Cache result
    await redis.setex(
        cache_key,
        timedelta(hours=1).seconds,
        json.dumps(result)
    )

    return result
```

## Error Handling Patterns

### Graceful Degradation

```python
@activity.defn
async def degradable_activity(input: dict) -> dict:
    """Activity with fallback options"""

    # Try primary
    try:
        result = await primary_agent.execute(input)
        return {"source": "primary", "result": result}
    except PrimaryAgentError as e:
        activity.logger.warning(f"Primary failed: {e}")

    # Try secondary
    try:
        result = await secondary_agent.execute(input)
        return {"source": "secondary", "result": result}
    except SecondaryAgentError as e:
        activity.logger.warning(f"Secondary failed: {e}")

    # Fallback to simple response
    activity.logger.info("Using fallback")
    return {
        "source": "fallback",
        "result": generate_fallback_response(input)
    }
```

### Partial Results

```python
@activity.defn
async def partial_result_activity(items: list) -> dict:
    """Activity that returns partial results on failure"""

    results = []
    errors = []

    for i, item in enumerate(items):
        try:
            activity.heartbeat(f"Processing item {i+1}/{len(items)}")
            result = await process_item(item)
            results.append({"item": item, "result": result})
        except Exception as e:
            errors.append({"item": item, "error": str(e)})

    # Return what we have
    return {
        "results": results,
        "errors": errors,
        "success_rate": len(results) / len(items)
    }
```

## Testing Activities

```python
import pytest
from temporalio.testing import ActivityEnvironment

class TestAgentActivity:
    @pytest.fixture
    def env(self):
        return ActivityEnvironment()

    async def test_successful_execution(self, env):
        result = await env.run(
            agent_activity,
            AgentInput(task="test task")
        )
        assert result.result is not None
        assert result.tokens_used > 0

    async def test_heartbeat(self, env):
        heartbeats = []

        def capture_heartbeat(details):
            heartbeats.append(details)

        env.on_heartbeat = capture_heartbeat

        await env.run(
            long_running_agent_activity,
            "test task"
        )

        assert len(heartbeats) > 0
        assert heartbeats[-1]["step"] == heartbeats[-1]["total"]

    async def test_cancellation(self, env):
        # Start activity
        task = asyncio.create_task(
            env.run(long_running_agent_activity, "test")
        )

        # Cancel after short delay
        await asyncio.sleep(0.1)
        env.cancel()

        with pytest.raises(asyncio.CancelledError):
            await task
```

## Summary

| Pattern | Use Case | Key Feature |
|---------|----------|-------------|
| Basic | Simple operations | Structured I/O |
| Heartbeat | Long-running | Progress tracking |
| Streaming | LLM responses | Incremental output |
| Pooled | Database access | Resource efficiency |
| Rate Limited | API calls | Throughput control |
| Cached | Repeated queries | Performance |
| Degradable | Unreliable services | Resilience |
