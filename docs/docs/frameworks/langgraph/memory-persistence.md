---
sidebar_position: 4
title: Memory & Persistence
description: State persistence and memory management in LangGraph
---

# Memory & Persistence

## Overview

LangGraph provides built-in support for persisting state across invocations, enabling long-running conversations, workflow recovery, and stateful agents. This document covers checkpointing, memory patterns, and persistence strategies.

## Checkpointing

### Built-in Checkpointers

```python
from langgraph.checkpoint.memory import MemorySaver
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.checkpoint.sqlite import SqliteSaver

# In-memory (development/testing)
memory_saver = MemorySaver()

# SQLite (local persistence)
sqlite_saver = SqliteSaver.from_conn_string("sqlite:///checkpoints.db")

# PostgreSQL (production)
postgres_saver = PostgresSaver.from_conn_string(
    "postgresql://user:pass@localhost/langgraph"
)

# Compile graph with checkpointer
app = graph.compile(checkpointer=postgres_saver)
```

### Using Checkpoints

```python
from langchain_core.messages import HumanMessage

# Invoke with thread_id for persistence
config = {"configurable": {"thread_id": "user-123-conversation-1"}}

# First invocation
result1 = await app.ainvoke(
    {"messages": [HumanMessage(content="Hello!")]},
    config=config
)

# Second invocation - continues conversation
result2 = await app.ainvoke(
    {"messages": [HumanMessage(content="What did I just say?")]},
    config=config
)
# Result includes history: "Hello!" followed by response

# Get current state
state = await app.aget_state(config)
print(f"Messages: {len(state.values['messages'])}")

# Get state history
history = [s async for s in app.aget_state_history(config)]
for checkpoint in history:
    print(f"Step: {checkpoint.metadata.get('step')}")
```

### Checkpoint Namespacing

```python
# Namespace for organization
config = {
    "configurable": {
        "thread_id": "conv-123",
        "checkpoint_ns": "production",  # Namespace
        "checkpoint_id": None  # Auto-generated
    }
}

# Access specific checkpoint
config_with_checkpoint = {
    "configurable": {
        "thread_id": "conv-123",
        "checkpoint_id": "checkpoint-abc-123"
    }
}

# Resume from specific checkpoint
state = await app.aget_state(config_with_checkpoint)
result = await app.ainvoke(
    {"messages": [HumanMessage(content="Continue...")]},
    config=config_with_checkpoint
)
```

## State Management Patterns

### Conversation Memory

```python
from langchain_core.messages import BaseMessage, trim_messages
from typing import Annotated
import operator

class ConversationState(TypedDict):
    messages: Annotated[list[BaseMessage], operator.add]
    summary: str | None
    context: dict

async def manage_memory_node(state: ConversationState) -> dict:
    """Manage conversation memory with summarization"""
    messages = state["messages"]

    # If conversation is too long, summarize older messages
    if len(messages) > 20:
        # Keep last 10 messages
        recent = messages[-10:]

        # Summarize older messages
        older = messages[:-10]
        summary_prompt = f"""Summarize this conversation:
        {[m.content for m in older]}
        Previous summary: {state.get('summary', 'None')}
        """

        new_summary = await summarize_llm.ainvoke(summary_prompt)

        return {
            "messages": recent,  # Replace with trimmed
            "summary": new_summary.content
        }

    return {}

async def chat_node(state: ConversationState) -> dict:
    """Chat with memory context"""
    context = []

    if state.get("summary"):
        context.append(f"Previous conversation summary: {state['summary']}")

    messages = state["messages"]

    response = await chat_llm.ainvoke(
        context + messages
    )

    return {"messages": [response]}
```

### Working Memory vs Long-Term Memory

```python
from neo4j import AsyncGraphDatabase

class MemoryManager:
    """Manages both working and long-term memory"""

    def __init__(self, neo4j_driver, redis_client):
        self.neo4j = neo4j_driver
        self.redis = redis_client

    async def get_working_memory(
        self,
        session_id: str
    ) -> dict:
        """Get working memory from Redis"""
        data = await self.redis.hgetall(f"memory:{session_id}")
        return {k.decode(): json.loads(v) for k, v in data.items()}

    async def update_working_memory(
        self,
        session_id: str,
        key: str,
        value: any
    ):
        """Update working memory"""
        await self.redis.hset(
            f"memory:{session_id}",
            key,
            json.dumps(value)
        )
        # Set TTL for working memory
        await self.redis.expire(f"memory:{session_id}", 3600)

    async def commit_to_long_term(
        self,
        session_id: str,
        user_id: str
    ):
        """Commit working memory to long-term storage"""
        working = await self.get_working_memory(session_id)

        async with self.neo4j.session() as session:
            await session.run("""
                MERGE (u:User {id: $user_id})
                MERGE (m:Memory {session_id: $session_id})
                SET m.data = $data,
                    m.committed_at = datetime()
                MERGE (u)-[:HAS_MEMORY]->(m)
            """, {
                "user_id": user_id,
                "session_id": session_id,
                "data": json.dumps(working)
            })

    async def recall_relevant(
        self,
        user_id: str,
        query: str,
        limit: int = 5
    ) -> list[dict]:
        """Recall relevant long-term memories"""
        # Use vector similarity or keyword matching
        async with self.neo4j.session() as session:
            result = await session.run("""
                MATCH (u:User {id: $user_id})-[:HAS_MEMORY]->(m:Memory)
                WHERE m.data CONTAINS $query
                RETURN m.data as data, m.committed_at as timestamp
                ORDER BY m.committed_at DESC
                LIMIT $limit
            """, {
                "user_id": user_id,
                "query": query,
                "limit": limit
            })
            return [record.data() async for record in result]

class MemoryState(TypedDict):
    messages: list
    working_memory: dict
    recalled_memories: list
    session_id: str
    user_id: str

async def recall_memory_node(state: MemoryState) -> dict:
    """Recall relevant memories at start of interaction"""
    last_message = state["messages"][-1].content

    memories = await memory_manager.recall_relevant(
        state["user_id"],
        last_message
    )

    return {"recalled_memories": memories}

async def commit_memory_node(state: MemoryState) -> dict:
    """Commit important information to long-term memory"""
    await memory_manager.commit_to_long_term(
        state["session_id"],
        state["user_id"]
    )
    return {}
```

### Entity Memory

```python
from pydantic import BaseModel

class Entity(BaseModel):
    name: str
    type: str
    attributes: dict
    mentions: list[str]

class EntityMemoryState(TypedDict):
    messages: list
    entities: dict[str, Entity]

async def extract_entities_node(state: EntityMemoryState) -> dict:
    """Extract and update entities from conversation"""
    messages = state["messages"]
    existing_entities = state.get("entities", {})

    # Extract entities from latest message
    extraction_prompt = f"""
    Extract entities from this message:
    {messages[-1].content}

    Existing entities: {list(existing_entities.keys())}

    Return JSON: {{"entities": [{{"name": "", "type": "", "attributes": {{}}}}]}}
    """

    result = await extraction_llm.ainvoke(extraction_prompt)
    new_entities = json.loads(result.content)["entities"]

    # Merge with existing
    updated = dict(existing_entities)
    for entity in new_entities:
        name = entity["name"]
        if name in updated:
            # Update existing entity
            updated[name].attributes.update(entity.get("attributes", {}))
            updated[name].mentions.append(messages[-1].content[:50])
        else:
            # Add new entity
            updated[name] = Entity(
                name=name,
                type=entity["type"],
                attributes=entity.get("attributes", {}),
                mentions=[messages[-1].content[:50]]
            )

    return {"entities": updated}

async def entity_aware_response_node(state: EntityMemoryState) -> dict:
    """Generate response using entity memory"""
    entities_context = "\n".join([
        f"- {e.name} ({e.type}): {e.attributes}"
        for e in state.get("entities", {}).values()
    ])

    prompt = f"""
    Known entities:
    {entities_context}

    Conversation:
    {state['messages']}

    Generate a response that correctly references known entities.
    """

    response = await chat_llm.ainvoke(prompt)
    return {"messages": [response]}
```

## Persistence Backends

### Custom Checkpointer

```python
from langgraph.checkpoint.base import BaseCheckpointSaver
from typing import Optional, Iterator
import json

class RedisCheckpointer(BaseCheckpointSaver):
    """Custom Redis-based checkpointer"""

    def __init__(self, redis_client):
        self.redis = redis_client

    def _make_key(self, thread_id: str, checkpoint_id: str) -> str:
        return f"checkpoint:{thread_id}:{checkpoint_id}"

    async def aget(
        self,
        config: dict
    ) -> Optional[dict]:
        """Get checkpoint"""
        thread_id = config["configurable"]["thread_id"]
        checkpoint_id = config["configurable"].get("checkpoint_id")

        if checkpoint_id:
            key = self._make_key(thread_id, checkpoint_id)
        else:
            # Get latest
            key = await self.redis.get(f"latest:{thread_id}")
            if not key:
                return None
            key = key.decode()

        data = await self.redis.get(key)
        if data:
            return json.loads(data)
        return None

    async def aput(
        self,
        config: dict,
        checkpoint: dict
    ) -> dict:
        """Save checkpoint"""
        thread_id = config["configurable"]["thread_id"]
        checkpoint_id = str(uuid.uuid4())

        key = self._make_key(thread_id, checkpoint_id)

        # Save checkpoint
        await self.redis.set(key, json.dumps(checkpoint))

        # Update latest pointer
        await self.redis.set(f"latest:{thread_id}", key)

        return {
            "configurable": {
                "thread_id": thread_id,
                "checkpoint_id": checkpoint_id
            }
        }

    async def alist(
        self,
        config: dict
    ) -> Iterator[dict]:
        """List checkpoints for thread"""
        thread_id = config["configurable"]["thread_id"]
        pattern = f"checkpoint:{thread_id}:*"

        keys = await self.redis.keys(pattern)
        for key in keys:
            data = await self.redis.get(key)
            if data:
                yield json.loads(data)
```

### MongoDB Checkpointer

```python
from motor.motor_asyncio import AsyncIOMotorClient

class MongoCheckpointer(BaseCheckpointSaver):
    """MongoDB-based checkpointer"""

    def __init__(self, mongo_uri: str, db_name: str = "langgraph"):
        self.client = AsyncIOMotorClient(mongo_uri)
        self.db = self.client[db_name]
        self.collection = self.db.checkpoints

    async def aget(self, config: dict) -> Optional[dict]:
        thread_id = config["configurable"]["thread_id"]
        checkpoint_id = config["configurable"].get("checkpoint_id")

        query = {"thread_id": thread_id}
        if checkpoint_id:
            query["checkpoint_id"] = checkpoint_id

        doc = await self.collection.find_one(
            query,
            sort=[("created_at", -1)]
        )

        if doc:
            return doc["checkpoint"]
        return None

    async def aput(self, config: dict, checkpoint: dict) -> dict:
        thread_id = config["configurable"]["thread_id"]
        checkpoint_id = str(uuid.uuid4())

        await self.collection.insert_one({
            "thread_id": thread_id,
            "checkpoint_id": checkpoint_id,
            "checkpoint": checkpoint,
            "created_at": datetime.utcnow()
        })

        return {
            "configurable": {
                "thread_id": thread_id,
                "checkpoint_id": checkpoint_id
            }
        }

    async def alist(self, config: dict):
        thread_id = config["configurable"]["thread_id"]

        cursor = self.collection.find(
            {"thread_id": thread_id}
        ).sort("created_at", -1)

        async for doc in cursor:
            yield doc["checkpoint"]
```

## Memory Cleanup

```python
class MemoryCleanup:
    """Manage memory cleanup and retention"""

    def __init__(
        self,
        checkpointer: BaseCheckpointSaver,
        retention_days: int = 30
    ):
        self.checkpointer = checkpointer
        self.retention_days = retention_days

    async def cleanup_old_checkpoints(
        self,
        thread_id: str,
        keep_last: int = 10
    ):
        """Remove old checkpoints, keeping last N"""
        checkpoints = []

        async for cp in self.checkpointer.alist(
            {"configurable": {"thread_id": thread_id}}
        ):
            checkpoints.append(cp)

        # Sort by timestamp
        checkpoints.sort(
            key=lambda c: c.get("timestamp", ""),
            reverse=True
        )

        # Delete old ones
        for cp in checkpoints[keep_last:]:
            await self.checkpointer.adelete(
                {"configurable": {
                    "thread_id": thread_id,
                    "checkpoint_id": cp["checkpoint_id"]
                }}
            )

    async def cleanup_expired(self):
        """Remove all expired checkpoints"""
        cutoff = datetime.utcnow() - timedelta(days=self.retention_days)

        # Implementation depends on backend
        # For Postgres:
        await self.checkpointer.db.execute(
            "DELETE FROM checkpoints WHERE created_at < $1",
            cutoff
        )
```

## Summary

| Memory Type | Storage | Lifetime | Use Case |
|------------|---------|----------|----------|
| Working | Redis | Session | Active conversation |
| Conversation | Checkpoint | Thread | Multi-turn dialogue |
| Entity | Graph DB | User | Knowledge about entities |
| Long-term | Neo4j | Permanent | Historical context |
| Episodic | Vector DB | Permanent | Experience recall |
