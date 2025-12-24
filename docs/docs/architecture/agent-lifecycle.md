---
sidebar_position: 6
title: Agent Lifecycle
description: Complete lifecycle management of agents in a Multi-Agent System
---

# Agent Lifecycle

## Overview

Understanding and properly managing the agent lifecycle is crucial for building robust Multi-Agent Systems. This document covers the complete lifecycle from initialization to termination.

## Lifecycle Phases

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Agent Lifecycle Diagram                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│     ┌──────────┐                                                            │
│     │  CREATE  │                                                            │
│     └────┬─────┘                                                            │
│          │                                                                   │
│          ▼                                                                   │
│     ┌──────────┐     Failed        ┌──────────┐                            │
│     │  INIT    │ ───────────────►  │  ERROR   │                            │
│     └────┬─────┘                   └────┬─────┘                            │
│          │ Success                      │                                   │
│          ▼                              │ Retry/Recover                     │
│     ┌──────────┐                        │                                   │
│     │  READY   │ ◄──────────────────────┘                                  │
│     └────┬─────┘                                                            │
│          │                                                                   │
│          │ Receive Task                                                      │
│          ▼                                                                   │
│     ┌──────────┐     Timeout/Error  ┌──────────┐                           │
│     │ RUNNING  │ ─────────────────► │ RECOVERY │                           │
│     └────┬─────┘                    └────┬─────┘                           │
│          │                               │                                   │
│          │ Complete                      │ Recovered                         │
│          ▼                               │                                   │
│     ┌──────────┐                         │                                   │
│     │  IDLE    │ ◄───────────────────────┘                                  │
│     └────┬─────┘                                                            │
│          │                                                                   │
│          │ No tasks for TTL / Shutdown signal                               │
│          ▼                                                                   │
│     ┌──────────┐                                                            │
│     │ DRAINING │                                                            │
│     └────┬─────┘                                                            │
│          │                                                                   │
│          │ All tasks completed                                              │
│          ▼                                                                   │
│     ┌──────────┐                                                            │
│     │TERMINATED│                                                            │
│     └──────────┘                                                            │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Lifecycle Implementation

### State Machine Definition

```python
from enum import Enum, auto
from transitions import Machine
from typing import Optional, Callable
import asyncio

class AgentState(Enum):
    CREATED = auto()
    INITIALIZING = auto()
    READY = auto()
    RUNNING = auto()
    IDLE = auto()
    RECOVERY = auto()
    DRAINING = auto()
    TERMINATED = auto()
    ERROR = auto()

class AgentLifecycle:
    states = [s.name.lower() for s in AgentState]

    transitions = [
        # Initialization
        {'trigger': 'initialize', 'source': 'created', 'dest': 'initializing'},
        {'trigger': 'init_complete', 'source': 'initializing', 'dest': 'ready'},
        {'trigger': 'init_failed', 'source': 'initializing', 'dest': 'error'},

        # Normal operation
        {'trigger': 'start_task', 'source': ['ready', 'idle'], 'dest': 'running'},
        {'trigger': 'complete_task', 'source': 'running', 'dest': 'idle'},
        {'trigger': 'task_failed', 'source': 'running', 'dest': 'recovery'},

        # Recovery
        {'trigger': 'recovered', 'source': 'recovery', 'dest': 'idle'},
        {'trigger': 'recovery_failed', 'source': 'recovery', 'dest': 'error'},

        # Error handling
        {'trigger': 'retry', 'source': 'error', 'dest': 'initializing'},
        {'trigger': 'recover', 'source': 'error', 'dest': 'ready'},

        # Shutdown
        {'trigger': 'drain', 'source': ['ready', 'idle'], 'dest': 'draining'},
        {'trigger': 'shutdown', 'source': 'draining', 'dest': 'terminated'},
        {'trigger': 'force_shutdown', 'source': '*', 'dest': 'terminated'},
    ]

    def __init__(self, agent_id: str):
        self.agent_id = agent_id
        self.machine = Machine(
            model=self,
            states=self.states,
            transitions=self.transitions,
            initial='created',
            after_state_change='on_state_change'
        )
        self._callbacks: dict[str, list[Callable]] = {}

    def on_state_change(self):
        """Called after every state change"""
        logger.info(f"Agent {self.agent_id} state: {self.state}")
        self._emit_event('state_changed', self.state)

    def register_callback(
        self,
        event: str,
        callback: Callable
    ) -> None:
        """Register callback for lifecycle events"""
        if event not in self._callbacks:
            self._callbacks[event] = []
        self._callbacks[event].append(callback)

    def _emit_event(self, event: str, data: any) -> None:
        """Emit lifecycle event to callbacks"""
        for callback in self._callbacks.get(event, []):
            callback(self.agent_id, event, data)
```

### Complete Agent Implementation

```python
from abc import ABC, abstractmethod
import signal

class ManagedAgent(ABC):
    def __init__(self, agent_id: str, config: AgentConfig):
        self.agent_id = agent_id
        self.config = config
        self.lifecycle = AgentLifecycle(agent_id)
        self._current_task: Optional[Task] = None
        self._shutdown_event = asyncio.Event()

        # Register signal handlers
        signal.signal(signal.SIGTERM, self._handle_sigterm)
        signal.signal(signal.SIGINT, self._handle_sigint)

    async def start(self) -> None:
        """Start the agent"""
        self.lifecycle.initialize()

        try:
            await self._initialize()
            self.lifecycle.init_complete()
            await self._run_loop()
        except Exception as e:
            self.lifecycle.init_failed()
            raise

    async def _initialize(self) -> None:
        """Initialize agent resources"""
        # Load configuration
        await self._load_config()

        # Connect to services
        await self._connect_services()

        # Register with orchestrator
        await self._register()

        # Initialize telemetry
        self._setup_telemetry()

    @abstractmethod
    async def _load_config(self) -> None:
        """Load agent-specific configuration"""
        pass

    @abstractmethod
    async def _connect_services(self) -> None:
        """Connect to required services"""
        pass

    async def _run_loop(self) -> None:
        """Main agent run loop"""
        idle_since = datetime.utcnow()

        while not self._shutdown_event.is_set():
            try:
                # Check for tasks
                task = await self._poll_task(timeout=5.0)

                if task:
                    idle_since = datetime.utcnow()
                    await self._execute_task(task)
                else:
                    # Check idle timeout
                    idle_duration = datetime.utcnow() - idle_since
                    if idle_duration > self.config.idle_timeout:
                        logger.info("Idle timeout reached, initiating drain")
                        self.lifecycle.drain()
                        break

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in run loop: {e}")
                await asyncio.sleep(1)

        await self._shutdown()

    async def _execute_task(self, task: Task) -> None:
        """Execute a single task"""
        self._current_task = task
        self.lifecycle.start_task()

        try:
            result = await self._process_task(task)
            await self._report_result(task, result)
            self.lifecycle.complete_task()
        except RecoverableError as e:
            self.lifecycle.task_failed()
            await self._handle_recovery(task, e)
        except Exception as e:
            self.lifecycle.task_failed()
            await self._report_error(task, e)
        finally:
            self._current_task = None

    @abstractmethod
    async def _process_task(self, task: Task) -> TaskResult:
        """Process a task - implement in subclass"""
        pass

    async def _handle_recovery(
        self,
        task: Task,
        error: RecoverableError
    ) -> None:
        """Handle task recovery"""
        retry_count = task.metadata.get('retry_count', 0)

        if retry_count < self.config.max_retries:
            # Schedule retry
            task.metadata['retry_count'] = retry_count + 1
            await self._schedule_retry(task, delay=2 ** retry_count)
            self.lifecycle.recovered()
        else:
            # Max retries exceeded
            await self._report_error(task, error)
            self.lifecycle.recovered()

    async def _shutdown(self) -> None:
        """Graceful shutdown"""
        logger.info(f"Agent {self.agent_id} shutting down")

        # Wait for current task to complete
        if self._current_task:
            logger.info("Waiting for current task to complete")
            await asyncio.sleep(30)  # Wait up to 30s

        # Deregister from orchestrator
        await self._deregister()

        # Close connections
        await self._close_connections()

        self.lifecycle.shutdown()
        logger.info(f"Agent {self.agent_id} terminated")

    def _handle_sigterm(self, signum, frame):
        """Handle SIGTERM signal"""
        logger.info("Received SIGTERM, initiating graceful shutdown")
        self._shutdown_event.set()

    def _handle_sigint(self, signum, frame):
        """Handle SIGINT signal"""
        logger.info("Received SIGINT, forcing shutdown")
        self.lifecycle.force_shutdown()
        sys.exit(0)
```

## Health Monitoring

### Health Check Implementation

```python
from dataclasses import dataclass
from enum import Enum

class HealthStatus(Enum):
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNHEALTHY = "unhealthy"

@dataclass
class HealthCheckResult:
    status: HealthStatus
    checks: dict[str, bool]
    message: str
    timestamp: str

class AgentHealthMonitor:
    def __init__(self, agent: ManagedAgent):
        self.agent = agent
        self.checks: list[HealthCheck] = []

    def register_check(self, check: HealthCheck) -> None:
        """Register a health check"""
        self.checks.append(check)

    async def check_health(self) -> HealthCheckResult:
        """Run all health checks"""
        results = {}

        for check in self.checks:
            try:
                results[check.name] = await check.run()
            except Exception as e:
                results[check.name] = False
                logger.error(f"Health check {check.name} failed: {e}")

        # Determine overall status
        if all(results.values()):
            status = HealthStatus.HEALTHY
            message = "All checks passed"
        elif any(results.values()):
            status = HealthStatus.DEGRADED
            failed = [k for k, v in results.items() if not v]
            message = f"Some checks failed: {failed}"
        else:
            status = HealthStatus.UNHEALTHY
            message = "All checks failed"

        return HealthCheckResult(
            status=status,
            checks=results,
            message=message,
            timestamp=datetime.utcnow().isoformat()
        )

# Example health checks
class ServiceConnectivityCheck(HealthCheck):
    name = "service_connectivity"

    async def run(self) -> bool:
        try:
            await self.agent.neo4j_client.verify_connectivity()
            return True
        except Exception:
            return False

class MemoryUsageCheck(HealthCheck):
    name = "memory_usage"
    threshold_mb = 512

    async def run(self) -> bool:
        import psutil
        process = psutil.Process()
        memory_mb = process.memory_info().rss / 1024 / 1024
        return memory_mb < self.threshold_mb
```

### Liveness and Readiness Probes

```python
from fastapi import FastAPI, Response

app = FastAPI()

@app.get("/health/live")
async def liveness_probe():
    """Kubernetes liveness probe"""
    if agent.lifecycle.state == 'terminated':
        return Response(status_code=503)
    return {"status": "alive"}

@app.get("/health/ready")
async def readiness_probe():
    """Kubernetes readiness probe"""
    if agent.lifecycle.state not in ['ready', 'idle', 'running']:
        return Response(status_code=503)

    health = await agent.health_monitor.check_health()
    if health.status == HealthStatus.UNHEALTHY:
        return Response(status_code=503)

    return {
        "status": "ready",
        "checks": health.checks
    }

@app.get("/health/startup")
async def startup_probe():
    """Kubernetes startup probe"""
    if agent.lifecycle.state in ['created', 'initializing']:
        return Response(status_code=503)
    return {"status": "started"}
```

## Supervision Strategies

### Supervisor Agent Pattern

```python
class SupervisorAgent:
    """Manages lifecycle of worker agents"""

    def __init__(self, config: SupervisorConfig):
        self.config = config
        self.workers: dict[str, WorkerHandle] = {}
        self.restart_counts: dict[str, int] = {}

    async def spawn_worker(
        self,
        worker_type: str,
        config: WorkerConfig
    ) -> str:
        """Spawn a new worker agent"""
        worker_id = str(uuid.uuid4())

        worker = await self._create_worker(worker_type, config)
        handle = WorkerHandle(
            worker_id=worker_id,
            worker=worker,
            spawn_time=datetime.utcnow()
        )

        self.workers[worker_id] = handle
        self.restart_counts[worker_id] = 0

        # Start monitoring
        asyncio.create_task(self._monitor_worker(worker_id))

        return worker_id

    async def _monitor_worker(self, worker_id: str) -> None:
        """Monitor worker health and restart if needed"""
        while worker_id in self.workers:
            handle = self.workers[worker_id]

            try:
                health = await handle.worker.check_health()

                if health.status == HealthStatus.UNHEALTHY:
                    await self._handle_unhealthy_worker(worker_id)

            except Exception as e:
                logger.error(f"Worker {worker_id} unreachable: {e}")
                await self._handle_failed_worker(worker_id)

            await asyncio.sleep(self.config.health_check_interval)

    async def _handle_failed_worker(self, worker_id: str) -> None:
        """Handle failed worker according to supervision strategy"""
        restart_count = self.restart_counts.get(worker_id, 0)

        if restart_count >= self.config.max_restarts:
            logger.error(f"Worker {worker_id} exceeded max restarts")
            await self._escalate(worker_id)
            return

        strategy = self.config.restart_strategy

        if strategy == RestartStrategy.ONE_FOR_ONE:
            await self._restart_one(worker_id)
        elif strategy == RestartStrategy.ONE_FOR_ALL:
            await self._restart_all()
        elif strategy == RestartStrategy.REST_FOR_ONE:
            await self._restart_rest(worker_id)

        self.restart_counts[worker_id] = restart_count + 1

    async def _restart_one(self, worker_id: str) -> None:
        """Restart single failed worker"""
        handle = self.workers[worker_id]

        # Terminate old worker
        await handle.worker.terminate()

        # Create new worker
        new_worker = await self._create_worker(
            handle.worker_type,
            handle.config
        )
        handle.worker = new_worker
        handle.spawn_time = datetime.utcnow()

        logger.info(f"Restarted worker {worker_id}")
```

## Summary

| Lifecycle Phase | Description | Actions |
|-----------------|-------------|---------|
| Created | Agent instance created | Allocate resources |
| Initializing | Loading config and connecting | Setup connections |
| Ready | Ready to accept tasks | Register with orchestrator |
| Running | Processing a task | Execute task logic |
| Idle | Waiting for tasks | Monitor for tasks |
| Recovery | Recovering from error | Apply recovery strategy |
| Draining | Completing final tasks | Stop accepting new tasks |
| Terminated | Shutdown complete | Release all resources |
| Error | Failed state | Attempt recovery or restart |
