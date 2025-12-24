---
sidebar_position: 9
title: Fault Tolerance
description: Building resilient Multi-Agent Systems that gracefully handle failures
---

# Fault Tolerance

## Overview

Fault tolerance is critical in distributed Multi-Agent Systems where failures are inevitable. This document covers strategies for building resilient systems that continue operating despite component failures.

## Failure Categories

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Failure Categories                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐ │
│  │   Agent Failures    │  │  Network Failures   │  │   Data Failures     │ │
│  ├─────────────────────┤  ├─────────────────────┤  ├─────────────────────┤ │
│  │ • Crash             │  │ • Timeout           │  │ • Corruption        │ │
│  │ • Memory exhaustion │  │ • Partition         │  │ • Inconsistency     │ │
│  │ • Infinite loop     │  │ • Message loss      │  │ • Version conflict  │ │
│  │ • Logic error       │  │ • Duplicate msgs    │  │ • Schema mismatch   │ │
│  │ • Resource leak     │  │ • High latency      │  │ • Missing data      │ │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────┘ │
│                                                                              │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────┐ │
│  │  External Service   │  │   LLM Failures      │  │  Cascade Failures   │ │
│  ├─────────────────────┤  ├─────────────────────┤  ├─────────────────────┤ │
│  │ • API unavailable   │  │ • Rate limiting     │  │ • Dependency chain  │ │
│  │ • Rate limiting     │  │ • Token exhaustion  │  │ • Thundering herd   │ │
│  │ • Authentication    │  │ • Context overflow  │  │ • Resource starvation│ │
│  │ • Version mismatch  │  │ • Hallucination     │  │ • Deadlock          │ │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────┘ │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Retry Patterns

### Exponential Backoff with Jitter

```python
import random
import asyncio
from functools import wraps
from typing import Callable, TypeVar, Type

T = TypeVar('T')

class RetryConfig:
    def __init__(
        self,
        max_attempts: int = 5,
        base_delay: float = 1.0,
        max_delay: float = 60.0,
        exponential_base: float = 2.0,
        jitter: bool = True,
        retryable_exceptions: tuple = (Exception,)
    ):
        self.max_attempts = max_attempts
        self.base_delay = base_delay
        self.max_delay = max_delay
        self.exponential_base = exponential_base
        self.jitter = jitter
        self.retryable_exceptions = retryable_exceptions

def with_retry(config: RetryConfig = RetryConfig()):
    """Decorator for retry with exponential backoff"""
    def decorator(func: Callable[..., T]) -> Callable[..., T]:
        @wraps(func)
        async def wrapper(*args, **kwargs) -> T:
            last_exception = None

            for attempt in range(config.max_attempts):
                try:
                    return await func(*args, **kwargs)
                except config.retryable_exceptions as e:
                    last_exception = e

                    if attempt == config.max_attempts - 1:
                        raise

                    # Calculate delay
                    delay = min(
                        config.base_delay * (config.exponential_base ** attempt),
                        config.max_delay
                    )

                    # Add jitter
                    if config.jitter:
                        delay = delay * (0.5 + random.random())

                    logger.warning(
                        f"Attempt {attempt + 1} failed: {e}. "
                        f"Retrying in {delay:.2f}s"
                    )
                    await asyncio.sleep(delay)

            raise last_exception

        return wrapper
    return decorator

# Usage
@with_retry(RetryConfig(
    max_attempts=5,
    retryable_exceptions=(ConnectionError, TimeoutError)
))
async def call_external_service(request: Request) -> Response:
    return await http_client.post("/api/process", json=request)
```

## Circuit Breaker Pattern

```python
from enum import Enum
from datetime import datetime, timedelta
import asyncio

class CircuitState(Enum):
    CLOSED = "closed"      # Normal operation
    OPEN = "open"          # Failing, reject requests
    HALF_OPEN = "half_open"  # Testing recovery

class CircuitBreaker:
    """Circuit breaker for preventing cascade failures"""

    def __init__(
        self,
        failure_threshold: int = 5,
        success_threshold: int = 2,
        timeout: timedelta = timedelta(seconds=30),
        half_open_max_calls: int = 3
    ):
        self.failure_threshold = failure_threshold
        self.success_threshold = success_threshold
        self.timeout = timeout
        self.half_open_max_calls = half_open_max_calls

        self.state = CircuitState.CLOSED
        self.failure_count = 0
        self.success_count = 0
        self.last_failure_time: Optional[datetime] = None
        self.half_open_calls = 0
        self._lock = asyncio.Lock()

    async def call(self, func: Callable, *args, **kwargs):
        """Execute function through circuit breaker"""
        async with self._lock:
            if not self._can_execute():
                raise CircuitOpenError(
                    f"Circuit is {self.state.value}"
                )

            if self.state == CircuitState.HALF_OPEN:
                self.half_open_calls += 1

        try:
            result = await func(*args, **kwargs)
            await self._on_success()
            return result
        except Exception as e:
            await self._on_failure()
            raise

    def _can_execute(self) -> bool:
        """Check if execution is allowed"""
        if self.state == CircuitState.CLOSED:
            return True

        if self.state == CircuitState.OPEN:
            # Check if timeout has passed
            if datetime.utcnow() - self.last_failure_time > self.timeout:
                self.state = CircuitState.HALF_OPEN
                self.half_open_calls = 0
                return True
            return False

        if self.state == CircuitState.HALF_OPEN:
            return self.half_open_calls < self.half_open_max_calls

        return False

    async def _on_success(self):
        """Handle successful execution"""
        async with self._lock:
            if self.state == CircuitState.HALF_OPEN:
                self.success_count += 1
                if self.success_count >= self.success_threshold:
                    self.state = CircuitState.CLOSED
                    self.failure_count = 0
                    self.success_count = 0
                    logger.info("Circuit closed - service recovered")
            else:
                self.failure_count = 0

    async def _on_failure(self):
        """Handle failed execution"""
        async with self._lock:
            self.failure_count += 1
            self.last_failure_time = datetime.utcnow()

            if self.state == CircuitState.HALF_OPEN:
                self.state = CircuitState.OPEN
                logger.warning("Circuit re-opened - recovery failed")
            elif self.failure_count >= self.failure_threshold:
                self.state = CircuitState.OPEN
                logger.warning("Circuit opened - too many failures")

class CircuitOpenError(Exception):
    pass
```

## Bulkhead Pattern

```python
from asyncio import Semaphore
from typing import Dict

class Bulkhead:
    """Isolate failures to prevent cascade"""

    def __init__(self, partitions: Dict[str, int]):
        """
        partitions: dict of partition_name -> max_concurrent
        """
        self.semaphores: Dict[str, Semaphore] = {
            name: Semaphore(max_concurrent)
            for name, max_concurrent in partitions.items()
        }
        self.stats: Dict[str, Dict] = {
            name: {"active": 0, "rejected": 0, "completed": 0}
            for name in partitions
        }

    async def execute(
        self,
        partition: str,
        func: Callable,
        *args,
        timeout: Optional[float] = None,
        **kwargs
    ):
        """Execute function within bulkhead partition"""
        if partition not in self.semaphores:
            raise ValueError(f"Unknown partition: {partition}")

        semaphore = self.semaphores[partition]

        # Try to acquire without blocking
        if not semaphore.locked():
            async with semaphore:
                self.stats[partition]["active"] += 1
                try:
                    if timeout:
                        return await asyncio.wait_for(
                            func(*args, **kwargs),
                            timeout=timeout
                        )
                    return await func(*args, **kwargs)
                finally:
                    self.stats[partition]["active"] -= 1
                    self.stats[partition]["completed"] += 1
        else:
            self.stats[partition]["rejected"] += 1
            raise BulkheadFullError(
                f"Partition {partition} is at capacity"
            )

# Usage
bulkhead = Bulkhead({
    "llm_calls": 10,      # Max 10 concurrent LLM calls
    "database": 20,       # Max 20 concurrent DB operations
    "external_api": 5     # Max 5 concurrent external API calls
})

async def process_with_llm(prompt: str) -> str:
    return await bulkhead.execute(
        "llm_calls",
        llm_client.generate,
        prompt,
        timeout=30.0
    )
```

## Timeout Management

```python
import asyncio
from contextlib import asynccontextmanager
from typing import Optional

class TimeoutManager:
    """Hierarchical timeout management"""

    def __init__(
        self,
        global_timeout: float = 300.0,  # 5 minutes
        default_operation_timeout: float = 30.0
    ):
        self.global_timeout = global_timeout
        self.default_timeout = default_operation_timeout
        self._global_deadline: Optional[float] = None

    @asynccontextmanager
    async def global_context(self):
        """Set global timeout context"""
        self._global_deadline = (
            asyncio.get_event_loop().time() + self.global_timeout
        )
        try:
            yield
        finally:
            self._global_deadline = None

    def remaining_time(self) -> float:
        """Get remaining time in global context"""
        if self._global_deadline is None:
            return float('inf')

        remaining = self._global_deadline - asyncio.get_event_loop().time()
        return max(0, remaining)

    @asynccontextmanager
    async def operation_timeout(
        self,
        timeout: Optional[float] = None
    ):
        """Timeout for individual operation"""
        effective_timeout = timeout or self.default_timeout

        # Cap at remaining global time
        remaining = self.remaining_time()
        if remaining < effective_timeout:
            effective_timeout = remaining

        if effective_timeout <= 0:
            raise TimeoutError("Global timeout exceeded")

        try:
            async with asyncio.timeout(effective_timeout):
                yield
        except asyncio.TimeoutError:
            raise TimeoutError(
                f"Operation timed out after {effective_timeout:.1f}s"
            )

# Usage
timeout_mgr = TimeoutManager(global_timeout=120.0)

async def complex_workflow():
    async with timeout_mgr.global_context():
        # Step 1: Research
        async with timeout_mgr.operation_timeout(30.0):
            research = await research_agent.run()

        # Step 2: Analysis (uses remaining time)
        async with timeout_mgr.operation_timeout(60.0):
            analysis = await analysis_agent.run(research)

        return analysis
```

## Fallback Strategies

```python
from typing import Callable, TypeVar, Optional, List
from dataclasses import dataclass

T = TypeVar('T')

@dataclass
class FallbackChain:
    """Chain of fallback strategies"""
    strategies: List[Callable[[], T]]
    default: T

    async def execute(self) -> T:
        """Execute strategies in order until one succeeds"""
        for i, strategy in enumerate(self.strategies):
            try:
                result = await strategy()
                if i > 0:
                    logger.info(
                        f"Fallback {i} succeeded after "
                        f"{i} failures"
                    )
                return result
            except Exception as e:
                logger.warning(f"Strategy {i} failed: {e}")
                continue

        logger.error("All strategies failed, using default")
        return self.default

# Practical fallback example
class LLMWithFallbacks:
    """LLM client with multiple fallback options"""

    def __init__(self):
        self.primary_client = OpenAIClient()
        self.fallback_client = AnthropicClient()
        self.cache = ResponseCache()

    async def generate(self, prompt: str) -> str:
        fallback = FallbackChain(
            strategies=[
                lambda: self._try_primary(prompt),
                lambda: self._try_fallback(prompt),
                lambda: self._try_cache(prompt),
            ],
            default="I apologize, but I'm unable to process "
                   "your request at this time."
        )

        return await fallback.execute()

    async def _try_primary(self, prompt: str) -> str:
        return await self.primary_client.generate(prompt)

    async def _try_fallback(self, prompt: str) -> str:
        return await self.fallback_client.generate(prompt)

    async def _try_cache(self, prompt: str) -> str:
        cached = await self.cache.get_similar(prompt)
        if cached:
            return cached
        raise CacheMissError("No similar cached response")
```

## Health-Based Load Balancing

```python
from dataclasses import dataclass
from typing import List, Optional
import random

@dataclass
class AgentHealth:
    agent_id: str
    healthy: bool
    response_time_ms: float
    error_rate: float
    last_check: datetime

class HealthAwareLoadBalancer:
    """Load balancer that considers agent health"""

    def __init__(
        self,
        agents: List[str],
        health_check_interval: float = 10.0
    ):
        self.agents = agents
        self.health_check_interval = health_check_interval
        self.health_status: Dict[str, AgentHealth] = {}
        self._check_task: Optional[asyncio.Task] = None

    async def start(self):
        """Start health checking"""
        self._check_task = asyncio.create_task(
            self._health_check_loop()
        )

    async def select_agent(
        self,
        required_capabilities: Optional[List[str]] = None
    ) -> str:
        """Select best available agent"""
        candidates = [
            agent_id for agent_id, health in self.health_status.items()
            if health.healthy
        ]

        if not candidates:
            raise NoHealthyAgentsError("No healthy agents available")

        # Weight by response time (faster = more likely)
        weights = []
        for agent_id in candidates:
            health = self.health_status[agent_id]
            # Inverse of response time as weight
            weight = 1000 / max(health.response_time_ms, 1)
            # Reduce weight based on error rate
            weight *= (1 - health.error_rate)
            weights.append(weight)

        # Weighted random selection
        return random.choices(candidates, weights=weights)[0]

    async def _health_check_loop(self):
        """Continuously check agent health"""
        while True:
            for agent_id in self.agents:
                try:
                    health = await self._check_agent_health(agent_id)
                    self.health_status[agent_id] = health
                except Exception as e:
                    self.health_status[agent_id] = AgentHealth(
                        agent_id=agent_id,
                        healthy=False,
                        response_time_ms=float('inf'),
                        error_rate=1.0,
                        last_check=datetime.utcnow()
                    )

            await asyncio.sleep(self.health_check_interval)

    async def _check_agent_health(self, agent_id: str) -> AgentHealth:
        """Check health of single agent"""
        start = asyncio.get_event_loop().time()

        try:
            response = await agent_client.health_check(agent_id)
            response_time = (asyncio.get_event_loop().time() - start) * 1000

            return AgentHealth(
                agent_id=agent_id,
                healthy=response.status == "healthy",
                response_time_ms=response_time,
                error_rate=response.recent_error_rate,
                last_check=datetime.utcnow()
            )
        except Exception:
            raise
```

## Graceful Degradation

```python
class GracefulDegradation:
    """System that degrades gracefully under pressure"""

    def __init__(self):
        self.feature_flags = {
            "use_advanced_reasoning": True,
            "enable_caching": True,
            "parallel_processing": True,
            "detailed_logging": True,
        }
        self.degradation_level = 0

    async def process_request(
        self,
        request: Request
    ) -> Response:
        """Process with current degradation level"""
        if self.degradation_level == 0:
            # Full functionality
            return await self._full_processing(request)
        elif self.degradation_level == 1:
            # Disable non-essential features
            return await self._reduced_processing(request)
        elif self.degradation_level == 2:
            # Minimal processing
            return await self._minimal_processing(request)
        else:
            # Emergency mode
            return self._static_response(request)

    def increase_degradation(self):
        """Increase degradation level"""
        self.degradation_level = min(3, self.degradation_level + 1)
        self._apply_degradation()
        logger.warning(
            f"Degradation increased to level {self.degradation_level}"
        )

    def decrease_degradation(self):
        """Decrease degradation level"""
        self.degradation_level = max(0, self.degradation_level - 1)
        self._apply_degradation()
        logger.info(
            f"Degradation decreased to level {self.degradation_level}"
        )

    def _apply_degradation(self):
        """Apply feature flags based on degradation level"""
        if self.degradation_level >= 1:
            self.feature_flags["detailed_logging"] = False
            self.feature_flags["parallel_processing"] = False
        if self.degradation_level >= 2:
            self.feature_flags["use_advanced_reasoning"] = False
        if self.degradation_level >= 3:
            self.feature_flags["enable_caching"] = False
```

## Summary

| Pattern | Purpose | Complexity | Use Case |
|---------|---------|------------|----------|
| Retry with Backoff | Transient failures | Low | Network errors |
| Circuit Breaker | Cascade prevention | Medium | Service calls |
| Bulkhead | Isolation | Medium | Resource protection |
| Timeout | Resource protection | Low | All operations |
| Fallback | Availability | Medium | Critical paths |
| Health-based LB | Reliability | High | Load distribution |
| Graceful Degradation | Availability | High | System overload |
