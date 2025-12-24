---
sidebar_position: 4
title: Communication Patterns
description: Inter-agent communication patterns and protocols
---

# Communication Patterns

## Overview

Effective communication between agents is crucial for a Multi-Agent System. This document covers the various communication patterns, protocols, and implementation strategies.

## Communication Paradigms

### 1. Synchronous Communication

Direct request-response pattern for time-sensitive operations.

```python
import httpx
from pydantic import BaseModel

class AgentRequest(BaseModel):
    task_id: str
    payload: dict
    timeout_ms: int = 5000

class AgentResponse(BaseModel):
    task_id: str
    result: dict
    processing_time_ms: int

class SyncAgentClient:
    def __init__(self, base_url: str):
        self.client = httpx.AsyncClient(base_url=base_url)

    async def call_agent(
        self,
        agent_id: str,
        request: AgentRequest
    ) -> AgentResponse:
        """Synchronous call to another agent"""
        response = await self.client.post(
            f"/agents/{agent_id}/execute",
            json=request.model_dump(),
            timeout=request.timeout_ms / 1000
        )
        response.raise_for_status()
        return AgentResponse(**response.json())
```

### 2. Asynchronous Communication

Event-driven communication via message queues.

```python
from aiokafka import AIOKafkaProducer, AIOKafkaConsumer
import json

class AsyncAgentMessaging:
    def __init__(self, bootstrap_servers: str):
        self.bootstrap_servers = bootstrap_servers
        self.producer = None
        self.consumer = None

    async def start(self):
        self.producer = AIOKafkaProducer(
            bootstrap_servers=self.bootstrap_servers,
            value_serializer=lambda v: json.dumps(v).encode()
        )
        await self.producer.start()

    async def publish_task(
        self,
        topic: str,
        task: dict,
        correlation_id: str
    ) -> None:
        """Publish task to message queue"""
        message = {
            "correlation_id": correlation_id,
            "timestamp": datetime.utcnow().isoformat(),
            "payload": task
        }
        await self.producer.send_and_wait(topic, message)

    async def subscribe_tasks(
        self,
        topic: str,
        group_id: str,
        handler: Callable
    ) -> None:
        """Subscribe to task queue"""
        consumer = AIOKafkaConsumer(
            topic,
            bootstrap_servers=self.bootstrap_servers,
            group_id=group_id,
            value_deserializer=lambda v: json.loads(v.decode())
        )
        await consumer.start()

        async for message in consumer:
            await handler(message.value)
```

### 3. Publish-Subscribe Pattern

Broadcasting events to multiple interested agents.

```
                    ┌─────────────────┐
                    │  Event Producer │
                    │    (Agent A)    │
                    └────────┬────────┘
                             │
                             ▼
                    ┌─────────────────┐
                    │   Event Topic   │
                    │ "task.completed"│
                    └────────┬────────┘
                             │
           ┌─────────────────┼─────────────────┐
           │                 │                 │
           ▼                 ▼                 ▼
    ┌─────────────┐   ┌─────────────┐   ┌─────────────┐
    │  Agent B    │   │  Agent C    │   │  Agent D    │
    │ (Subscriber)│   │ (Subscriber)│   │ (Subscriber)│
    └─────────────┘   └─────────────┘   └─────────────┘
```

```python
from dataclasses import dataclass
from typing import Callable, Dict, List

@dataclass
class Event:
    event_type: str
    source_agent: str
    payload: dict
    timestamp: str
    trace_id: str

class EventBus:
    def __init__(self):
        self._subscribers: Dict[str, List[Callable]] = {}

    def subscribe(
        self,
        event_type: str,
        handler: Callable[[Event], None]
    ) -> None:
        """Subscribe to event type"""
        if event_type not in self._subscribers:
            self._subscribers[event_type] = []
        self._subscribers[event_type].append(handler)

    async def publish(self, event: Event) -> None:
        """Publish event to all subscribers"""
        handlers = self._subscribers.get(event.event_type, [])
        await asyncio.gather(*[
            handler(event) for handler in handlers
        ])
```

## Message Protocols

### Protocol Buffer Definitions

```protobuf
// agent_messages.proto
syntax = "proto3";

package mas.agent;

import "google/protobuf/timestamp.proto";
import "google/protobuf/struct.proto";

// Core message envelope
message AgentMessage {
  string message_id = 1;
  string correlation_id = 2;
  string source_agent_id = 3;
  string target_agent_id = 4;
  google.protobuf.Timestamp timestamp = 5;
  MessageType type = 6;
  oneof content {
    TaskRequest task_request = 7;
    TaskResponse task_response = 8;
    AgentEvent event = 9;
  }
  map<string, string> metadata = 10;
}

enum MessageType {
  MESSAGE_TYPE_UNSPECIFIED = 0;
  MESSAGE_TYPE_TASK_REQUEST = 1;
  MESSAGE_TYPE_TASK_RESPONSE = 2;
  MESSAGE_TYPE_EVENT = 3;
  MESSAGE_TYPE_HEARTBEAT = 4;
}

message TaskRequest {
  string task_id = 1;
  string task_type = 2;
  google.protobuf.Struct parameters = 3;
  int32 priority = 4;
  int64 timeout_ms = 5;
}

message TaskResponse {
  string task_id = 1;
  TaskStatus status = 2;
  google.protobuf.Struct result = 3;
  string error_message = 4;
  int64 processing_time_ms = 5;
}

enum TaskStatus {
  TASK_STATUS_UNSPECIFIED = 0;
  TASK_STATUS_PENDING = 1;
  TASK_STATUS_IN_PROGRESS = 2;
  TASK_STATUS_COMPLETED = 3;
  TASK_STATUS_FAILED = 4;
  TASK_STATUS_CANCELLED = 5;
}

message AgentEvent {
  string event_type = 1;
  google.protobuf.Struct payload = 2;
}
```

### gRPC Service Definition

```protobuf
// agent_service.proto
syntax = "proto3";

package mas.agent;

import "agent_messages.proto";

service AgentService {
  // Synchronous task execution
  rpc ExecuteTask(TaskRequest) returns (TaskResponse);

  // Streaming task updates
  rpc ExecuteTaskStream(TaskRequest) returns (stream TaskUpdate);

  // Bidirectional communication
  rpc Communicate(stream AgentMessage) returns (stream AgentMessage);

  // Health check
  rpc HealthCheck(HealthCheckRequest) returns (HealthCheckResponse);
}

message TaskUpdate {
  string task_id = 1;
  UpdateType type = 2;
  string message = 3;
  float progress = 4;  // 0.0 to 1.0
}

enum UpdateType {
  UPDATE_TYPE_UNSPECIFIED = 0;
  UPDATE_TYPE_PROGRESS = 1;
  UPDATE_TYPE_LOG = 2;
  UPDATE_TYPE_RESULT = 3;
  UPDATE_TYPE_ERROR = 4;
}
```

## Conversation Patterns

### Request-Response with Correlation

```python
import uuid
from typing import Optional

class ConversationManager:
    def __init__(self):
        self._pending: Dict[str, asyncio.Future] = {}

    async def request(
        self,
        target_agent: str,
        message: dict,
        timeout: float = 30.0
    ) -> dict:
        """Send request and wait for correlated response"""
        correlation_id = str(uuid.uuid4())
        future = asyncio.get_event_loop().create_future()
        self._pending[correlation_id] = future

        try:
            await self._send_message(
                target_agent,
                message,
                correlation_id
            )
            return await asyncio.wait_for(future, timeout)
        finally:
            self._pending.pop(correlation_id, None)

    async def handle_response(
        self,
        correlation_id: str,
        response: dict
    ) -> None:
        """Handle incoming response"""
        future = self._pending.get(correlation_id)
        if future and not future.done():
            future.set_result(response)
```

### Multi-Agent Conversation

```
┌────────────────────────────────────────────────────────────────────────┐
│                    Multi-Agent Conversation Flow                        │
├────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  User ──────────────────────────────────────────────────────────────►  │
│    │                                                                    │
│    │  "Analyze this dataset and generate a report"                     │
│    │                                                                    │
│    ▼                                                                    │
│  ┌──────────────┐                                                      │
│  │ Coordinator  │                                                      │
│  │    Agent     │                                                      │
│  └──────┬───────┘                                                      │
│         │                                                               │
│         │  1. Parse request, create execution plan                     │
│         │                                                               │
│         ├────────────────────┐                                         │
│         │                    │                                          │
│         ▼                    ▼                                          │
│  ┌──────────────┐     ┌──────────────┐                                 │
│  │   Analysis   │     │   Research   │                                 │
│  │    Agent     │     │    Agent     │                                 │
│  └──────┬───────┘     └──────┬───────┘                                 │
│         │                    │                                          │
│         │  2. Parallel       │  2. Gather                              │
│         │     analysis       │     context                              │
│         │                    │                                          │
│         └────────┬───────────┘                                         │
│                  │                                                      │
│                  ▼                                                      │
│           ┌──────────────┐                                             │
│           │    Report    │                                             │
│           │    Agent     │                                             │
│           └──────┬───────┘                                             │
│                  │                                                      │
│                  │  3. Synthesize results                              │
│                  │                                                      │
│                  ▼                                                      │
│  ◄───────────────────────────────────────────────────────────── User  │
│                                                                         │
│    "Here is your analysis report..."                                   │
│                                                                         │
└────────────────────────────────────────────────────────────────────────┘
```

```python
class MultiAgentConversation:
    def __init__(self, agents: list[Agent]):
        self.agents = {a.agent_id: a for a in agents}
        self.conversation_log: list[Message] = []

    async def execute_plan(
        self,
        plan: ExecutionPlan
    ) -> ConversationResult:
        """Execute multi-agent conversation plan"""
        results = {}

        for step in plan.steps:
            if step.parallel:
                # Execute parallel steps
                step_results = await asyncio.gather(*[
                    self._execute_step(s, results)
                    for s in step.sub_steps
                ])
                for s, r in zip(step.sub_steps, step_results):
                    results[s.step_id] = r
            else:
                # Execute sequential step
                result = await self._execute_step(step, results)
                results[step.step_id] = result

        return ConversationResult(
            plan_id=plan.plan_id,
            results=results,
            conversation_log=self.conversation_log
        )

    async def _execute_step(
        self,
        step: PlanStep,
        context: dict
    ) -> StepResult:
        """Execute single conversation step"""
        agent = self.agents[step.agent_id]

        message = Message(
            role="system",
            content=step.prompt,
            context=self._build_context(step, context)
        )
        self.conversation_log.append(message)

        response = await agent.process(message)
        self.conversation_log.append(response)

        return StepResult(
            step_id=step.step_id,
            agent_id=step.agent_id,
            output=response.content
        )
```

## Error Handling in Communication

### Retry with Exponential Backoff

```python
from tenacity import (
    retry,
    stop_after_attempt,
    wait_exponential,
    retry_if_exception_type
)

class CommunicationError(Exception):
    pass

class TransientCommunicationError(CommunicationError):
    pass

class PermanentCommunicationError(CommunicationError):
    pass

class ResilientAgentClient:
    @retry(
        retry=retry_if_exception_type(TransientCommunicationError),
        stop=stop_after_attempt(5),
        wait=wait_exponential(multiplier=1, min=1, max=30),
        before_sleep=lambda retry_state: logger.warning(
            f"Retry attempt {retry_state.attempt_number}"
        )
    )
    async def send_message(
        self,
        agent_id: str,
        message: AgentMessage
    ) -> AgentResponse:
        """Send message with automatic retry"""
        try:
            return await self._send(agent_id, message)
        except TimeoutError as e:
            raise TransientCommunicationError(f"Timeout: {e}")
        except ConnectionError as e:
            raise TransientCommunicationError(f"Connection error: {e}")
        except ValidationError as e:
            raise PermanentCommunicationError(f"Invalid message: {e}")
```

### Circuit Breaker Pattern

```python
from circuitbreaker import circuit

class CircuitBreakerClient:
    @circuit(
        failure_threshold=5,
        recovery_timeout=30,
        expected_exception=TransientCommunicationError
    )
    async def call_agent(
        self,
        agent_id: str,
        request: AgentRequest
    ) -> AgentResponse:
        """Call agent with circuit breaker protection"""
        return await self._internal_call(agent_id, request)
```

## Communication Metrics

### Key Metrics to Track

```python
from opentelemetry import metrics

meter = metrics.get_meter(__name__)

# Message counters
messages_sent = meter.create_counter(
    "mas.messages.sent",
    description="Number of messages sent"
)

messages_received = meter.create_counter(
    "mas.messages.received",
    description="Number of messages received"
)

# Latency histogram
message_latency = meter.create_histogram(
    "mas.messages.latency",
    description="Message processing latency",
    unit="ms"
)

# Error counter
communication_errors = meter.create_counter(
    "mas.communication.errors",
    description="Communication errors"
)
```

## Summary

| Pattern | Use Case | Latency | Coupling |
|---------|----------|---------|----------|
| Sync Request-Response | Time-critical ops | Low | High |
| Async Message Queue | Background tasks | Variable | Low |
| Pub/Sub | Event broadcasting | Low | Very Low |
| Streaming | Real-time updates | Continuous | Medium |
| Bidirectional | Conversations | Variable | Medium |
