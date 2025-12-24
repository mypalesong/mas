---
sidebar_position: 5
title: State Management
description: Distributed state management strategies for Multi-Agent Systems
---

# State Management

## Overview

Managing state in a distributed Multi-Agent System is one of the most challenging aspects of the architecture. This document covers strategies for handling agent state, conversation history, and shared knowledge.

## State Categories

### 1. Agent Internal State

State private to an individual agent:

```python
from dataclasses import dataclass, field
from typing import Any, Dict, List
from enum import Enum

class AgentStatus(Enum):
    IDLE = "idle"
    PROCESSING = "processing"
    WAITING = "waiting"
    ERROR = "error"

@dataclass
class AgentInternalState:
    """Internal state of an agent"""
    agent_id: str
    status: AgentStatus = AgentStatus.IDLE
    current_task_id: Optional[str] = None
    memory: List[Dict[str, Any]] = field(default_factory=list)
    local_cache: Dict[str, Any] = field(default_factory=dict)
    metrics: Dict[str, float] = field(default_factory=dict)

    def update_memory(self, entry: Dict[str, Any]) -> None:
        """Add entry to agent memory"""
        self.memory.append({
            **entry,
            "timestamp": datetime.utcnow().isoformat()
        })
        # Keep memory bounded
        if len(self.memory) > 1000:
            self.memory = self.memory[-500:]
```

### 2. Conversation State

State shared within a conversation:

```python
@dataclass
class ConversationState:
    """State of a multi-agent conversation"""
    conversation_id: str
    participants: List[str]
    messages: List[Message] = field(default_factory=list)
    context: Dict[str, Any] = field(default_factory=dict)
    current_speaker: Optional[str] = None
    status: str = "active"

    def add_message(self, message: Message) -> None:
        """Add message to conversation history"""
        self.messages.append(message)
        self.context["last_message"] = message.content
        self.context["message_count"] = len(self.messages)
```

### 3. Workflow State

State managed by Temporal for durable execution:

```python
from temporalio import workflow
from dataclasses import dataclass

@dataclass
class WorkflowState:
    """Durable workflow state"""
    workflow_id: str
    current_step: str
    completed_steps: List[str]
    failed_steps: List[str]
    retry_counts: Dict[str, int]
    checkpoints: Dict[str, Any]

@workflow.defn
class AgentWorkflow:
    def __init__(self):
        self.state = WorkflowState(
            workflow_id="",
            current_step="init",
            completed_steps=[],
            failed_steps=[],
            retry_counts={},
            checkpoints={}
        )

    @workflow.run
    async def run(self, input: WorkflowInput) -> WorkflowResult:
        self.state.workflow_id = workflow.info().workflow_id

        # Step 1: Research
        self.state.current_step = "research"
        research_result = await workflow.execute_activity(
            research_activity,
            input.query,
            start_to_close_timeout=timedelta(minutes=5)
        )
        self.state.completed_steps.append("research")
        self.state.checkpoints["research"] = research_result

        # Step 2: Analysis
        self.state.current_step = "analysis"
        analysis_result = await workflow.execute_activity(
            analysis_activity,
            research_result,
            start_to_close_timeout=timedelta(minutes=10)
        )
        self.state.completed_steps.append("analysis")

        return WorkflowResult(
            research=research_result,
            analysis=analysis_result
        )
```

### 4. Global Shared State

State accessible by all agents:

```python
class GlobalStateManager:
    """Manages globally shared state in Neo4j"""

    def __init__(self, neo4j_driver):
        self.driver = neo4j_driver

    async def get_shared_context(
        self,
        context_key: str
    ) -> Dict[str, Any]:
        """Get shared context by key"""
        query = """
        MATCH (c:SharedContext {key: $key})
        RETURN c.data as data, c.updated_at as updated_at
        """
        async with self.driver.session() as session:
            result = await session.run(query, {"key": context_key})
            record = await result.single()
            return record["data"] if record else {}

    async def update_shared_context(
        self,
        context_key: str,
        data: Dict[str, Any],
        agent_id: str
    ) -> None:
        """Update shared context with optimistic locking"""
        query = """
        MERGE (c:SharedContext {key: $key})
        ON CREATE SET
            c.data = $data,
            c.created_at = datetime(),
            c.updated_at = datetime(),
            c.updated_by = $agent_id
        ON MATCH SET
            c.data = $data,
            c.updated_at = datetime(),
            c.updated_by = $agent_id
        """
        async with self.driver.session() as session:
            await session.run(query, {
                "key": context_key,
                "data": data,
                "agent_id": agent_id
            })
```

## State Persistence Strategies

### LangGraph State Persistence

```python
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.graph import StateGraph
from typing import TypedDict, Annotated
import operator

class AgentState(TypedDict):
    messages: Annotated[list, operator.add]
    context: dict
    current_agent: str
    iteration: int

# Create checkpointer
checkpointer = PostgresSaver.from_conn_string(
    "postgresql://user:pass@localhost/langgraph"
)

# Build graph with persistence
graph = StateGraph(AgentState)
graph.add_node("researcher", researcher_node)
graph.add_node("analyst", analyst_node)
graph.add_node("writer", writer_node)

# Compile with checkpointing
app = graph.compile(checkpointer=checkpointer)

# Run with thread_id for persistence
config = {"configurable": {"thread_id": "conversation-123"}}
result = await app.ainvoke(
    {"messages": [user_message], "iteration": 0},
    config=config
)

# Resume later
state = await app.aget_state(config)
print(f"Current state: {state.values}")
```

### Redis State Caching

```python
import redis.asyncio as redis
import json

class RedisStateCache:
    def __init__(self, redis_url: str):
        self.redis = redis.from_url(redis_url)

    async def cache_state(
        self,
        key: str,
        state: Dict[str, Any],
        ttl: int = 3600
    ) -> None:
        """Cache state with TTL"""
        await self.redis.setex(
            f"state:{key}",
            ttl,
            json.dumps(state, default=str)
        )

    async def get_cached_state(
        self,
        key: str
    ) -> Optional[Dict[str, Any]]:
        """Get cached state"""
        data = await self.redis.get(f"state:{key}")
        return json.loads(data) if data else None

    async def invalidate_state(self, key: str) -> None:
        """Invalidate cached state"""
        await self.redis.delete(f"state:{key}")
```

## Event Sourcing Pattern

Store state as a sequence of events:

```python
from dataclasses import dataclass
from typing import List
import json

@dataclass
class StateEvent:
    event_id: str
    event_type: str
    aggregate_id: str
    payload: Dict[str, Any]
    timestamp: str
    version: int

class EventStore:
    def __init__(self, db_connection):
        self.db = db_connection

    async def append_event(self, event: StateEvent) -> None:
        """Append event to store"""
        await self.db.execute("""
            INSERT INTO events (
                event_id, event_type, aggregate_id,
                payload, timestamp, version
            ) VALUES ($1, $2, $3, $4, $5, $6)
        """, event.event_id, event.event_type,
            event.aggregate_id, json.dumps(event.payload),
            event.timestamp, event.version)

    async def get_events(
        self,
        aggregate_id: str,
        from_version: int = 0
    ) -> List[StateEvent]:
        """Get events for aggregate"""
        rows = await self.db.fetch("""
            SELECT * FROM events
            WHERE aggregate_id = $1 AND version > $2
            ORDER BY version ASC
        """, aggregate_id, from_version)
        return [StateEvent(**row) for row in rows]

class AgentStateAggregate:
    def __init__(self, agent_id: str):
        self.agent_id = agent_id
        self.state = {}
        self.version = 0

    def apply_event(self, event: StateEvent) -> None:
        """Apply event to rebuild state"""
        if event.event_type == "StateUpdated":
            self.state.update(event.payload)
        elif event.event_type == "StateCleared":
            self.state = {}
        self.version = event.version

    async def rebuild_from_events(
        self,
        event_store: EventStore
    ) -> None:
        """Rebuild state from event history"""
        events = await event_store.get_events(self.agent_id)
        for event in events:
            self.apply_event(event)
```

## State Synchronization

### Conflict Resolution

```python
from enum import Enum

class ConflictResolution(Enum):
    LAST_WRITE_WINS = "lww"
    FIRST_WRITE_WINS = "fww"
    MERGE = "merge"
    CUSTOM = "custom"

class StateSynchronizer:
    def __init__(
        self,
        resolution: ConflictResolution = ConflictResolution.LAST_WRITE_WINS
    ):
        self.resolution = resolution

    def resolve_conflict(
        self,
        local_state: Dict[str, Any],
        remote_state: Dict[str, Any],
        local_version: int,
        remote_version: int
    ) -> Dict[str, Any]:
        """Resolve state conflicts"""
        if self.resolution == ConflictResolution.LAST_WRITE_WINS:
            return remote_state if remote_version > local_version else local_state

        elif self.resolution == ConflictResolution.MERGE:
            # Deep merge with remote taking precedence on conflicts
            return self._deep_merge(local_state, remote_state)

        elif self.resolution == ConflictResolution.CUSTOM:
            return self._custom_resolution(local_state, remote_state)

    def _deep_merge(
        self,
        base: Dict,
        override: Dict
    ) -> Dict:
        """Deep merge two dictionaries"""
        result = base.copy()
        for key, value in override.items():
            if key in result and isinstance(result[key], dict):
                result[key] = self._deep_merge(result[key], value)
            else:
                result[key] = value
        return result
```

## State Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         State Management Flow                            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   Agent Request                                                          │
│        │                                                                 │
│        ▼                                                                 │
│   ┌─────────────┐     Cache Hit?     ┌─────────────┐                   │
│   │   Redis     │ ──────Yes────────► │ Return      │                   │
│   │   Cache     │                    │ Cached State│                   │
│   └──────┬──────┘                    └─────────────┘                   │
│          │ No                                                           │
│          ▼                                                              │
│   ┌─────────────┐     Found?         ┌─────────────┐                   │
│   │ PostgreSQL  │ ──────Yes────────► │ Hydrate     │                   │
│   │ Checkpoint  │                    │ State       │                   │
│   └──────┬──────┘                    └──────┬──────┘                   │
│          │ No                               │                           │
│          ▼                                  ▼                           │
│   ┌─────────────┐                    ┌─────────────┐                   │
│   │ Initialize  │                    │ Update      │                   │
│   │ New State   │                    │ Cache       │                   │
│   └──────┬──────┘                    └──────┬──────┘                   │
│          │                                  │                           │
│          └──────────────┬───────────────────┘                          │
│                         │                                               │
│                         ▼                                               │
│                  ┌─────────────┐                                        │
│                  │ Process     │                                        │
│                  │ Request     │                                        │
│                  └──────┬──────┘                                        │
│                         │                                               │
│                         ▼                                               │
│   ┌─────────────────────────────────────────────────────┐              │
│   │                State Update Pipeline                 │              │
│   │                                                      │              │
│   │  1. Validate State Change                           │              │
│   │  2. Apply to Local State                            │              │
│   │  3. Persist to PostgreSQL                           │              │
│   │  4. Update Redis Cache                              │              │
│   │  5. Publish State Change Event                      │              │
│   │  6. Update Neo4j Knowledge Graph (if applicable)    │              │
│   │                                                      │              │
│   └─────────────────────────────────────────────────────┘              │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

## Best Practices

### 1. State Immutability

```python
from dataclasses import dataclass, replace
from typing import FrozenSet

@dataclass(frozen=True)
class ImmutableAgentState:
    """Immutable state prevents accidental mutations"""
    agent_id: str
    messages: tuple
    context: FrozenSet
    version: int

    def with_message(self, message: str) -> 'ImmutableAgentState':
        """Create new state with added message"""
        return replace(
            self,
            messages=self.messages + (message,),
            version=self.version + 1
        )
```

### 2. State Snapshots

```python
class StateSnapshotManager:
    async def create_snapshot(
        self,
        aggregate_id: str,
        state: Dict[str, Any],
        version: int
    ) -> None:
        """Create state snapshot for faster recovery"""
        await self.db.execute("""
            INSERT INTO state_snapshots
            (aggregate_id, state, version, created_at)
            VALUES ($1, $2, $3, NOW())
        """, aggregate_id, json.dumps(state), version)

    async def get_latest_snapshot(
        self,
        aggregate_id: str
    ) -> Optional[Tuple[Dict, int]]:
        """Get latest snapshot"""
        row = await self.db.fetchrow("""
            SELECT state, version FROM state_snapshots
            WHERE aggregate_id = $1
            ORDER BY version DESC LIMIT 1
        """, aggregate_id)
        return (json.loads(row['state']), row['version']) if row else None
```

### 3. State Validation

```python
from pydantic import BaseModel, validator

class ValidatedState(BaseModel):
    agent_id: str
    status: AgentStatus
    messages: List[dict]
    context: dict

    @validator('messages')
    def validate_messages(cls, v):
        if len(v) > 10000:
            raise ValueError("Message history too large")
        return v

    @validator('context')
    def validate_context(cls, v):
        max_size = 1024 * 1024  # 1MB
        if len(json.dumps(v)) > max_size:
            raise ValueError("Context size exceeds limit")
        return v
```

## Summary

| State Type | Storage | Persistence | Access Pattern |
|------------|---------|-------------|----------------|
| Internal | Memory | Optional | Agent-local |
| Conversation | PostgreSQL | Durable | Session-scoped |
| Workflow | Temporal | Durable | Workflow-scoped |
| Global | Neo4j | Durable | Cross-agent |
| Cache | Redis | Ephemeral | Fast access |
