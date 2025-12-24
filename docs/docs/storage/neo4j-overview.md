---
sidebar_position: 1
title: Neo4j Overview
description: Graph database for agent knowledge and relationships
---

# Neo4j Overview

## Why Graph Database for MAS?

Graph databases excel at modeling relationships between entities - perfect for:
- **Agent relationships** and hierarchies
- **Knowledge graphs** for agent reasoning
- **Conversation history** and context
- **Task dependencies** and workflows

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     Agent Knowledge Graph                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│    ┌─────────────┐                     ┌─────────────┐                      │
│    │   Agent A   │─────DELEGATES_TO───►│   Agent B   │                      │
│    │ (Supervisor)│                     │  (Worker)   │                      │
│    └──────┬──────┘                     └──────┬──────┘                      │
│           │                                   │                              │
│           │ KNOWS_ABOUT                       │ COMPLETED                    │
│           │                                   │                              │
│           ▼                                   ▼                              │
│    ┌─────────────┐                     ┌─────────────┐                      │
│    │   Topic     │◄────RELATES_TO──────│    Task     │                      │
│    │   (AI/ML)   │                     │  (Research) │                      │
│    └──────┬──────┘                     └─────────────┘                      │
│           │                                                                  │
│           │ HAS_SUBTOPIC                                                     │
│           │                                                                  │
│           ▼                                                                  │
│    ┌─────────────┐      ┌─────────────┐                                    │
│    │   Concept   │◄─────│   Entity    │                                    │
│    │ (Neural Net)│      │  (GPT-4)    │                                    │
│    └─────────────┘      └─────────────┘                                    │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Data Model

### Agent Graph Schema

```cypher
// Agent nodes
CREATE CONSTRAINT agent_id IF NOT EXISTS
FOR (a:Agent) REQUIRE a.id IS UNIQUE;

// Agent schema
(:Agent {
  id: STRING,
  name: STRING,
  type: STRING,          // 'supervisor', 'worker', 'specialist'
  capabilities: [STRING],
  status: STRING,
  created_at: DATETIME,
  updated_at: DATETIME
})

// Task nodes
(:Task {
  id: STRING,
  type: STRING,
  description: STRING,
  status: STRING,        // 'pending', 'in_progress', 'completed', 'failed'
  priority: INTEGER,
  created_at: DATETIME,
  completed_at: DATETIME
})

// Knowledge nodes
(:Concept {
  id: STRING,
  name: STRING,
  description: STRING,
  embedding: [FLOAT]     // Vector embedding for similarity
})

(:Entity {
  id: STRING,
  name: STRING,
  type: STRING,
  properties: MAP
})

// Relationships
(a:Agent)-[:SUPERVISES]->(b:Agent)
(a:Agent)-[:COMPLETED]->(t:Task)
(a:Agent)-[:KNOWS_ABOUT]->(c:Concept)
(t:Task)-[:DEPENDS_ON]->(t2:Task)
(c:Concept)-[:RELATES_TO]->(c2:Concept)
```

## Python Integration

### Neo4j Client

```python
from neo4j import AsyncGraphDatabase
from typing import Optional, List, Dict, Any
from dataclasses import dataclass

@dataclass
class Agent:
    id: str
    name: str
    type: str
    capabilities: List[str]
    status: str = "active"

class Neo4jAgentStore:
    def __init__(self, uri: str, user: str, password: str):
        self.driver = AsyncGraphDatabase.driver(uri, auth=(user, password))

    async def close(self):
        await self.driver.close()

    async def create_agent(self, agent: Agent) -> Agent:
        async with self.driver.session() as session:
            result = await session.run("""
                CREATE (a:Agent {
                    id: $id,
                    name: $name,
                    type: $type,
                    capabilities: $capabilities,
                    status: $status,
                    created_at: datetime()
                })
                RETURN a
            """, {
                "id": agent.id,
                "name": agent.name,
                "type": agent.type,
                "capabilities": agent.capabilities,
                "status": agent.status
            })
            record = await result.single()
            return agent

    async def get_agent(self, agent_id: str) -> Optional[Agent]:
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (a:Agent {id: $id})
                RETURN a
            """, {"id": agent_id})
            record = await result.single()
            if record:
                node = record["a"]
                return Agent(**dict(node))
            return None

    async def find_capable_agents(
        self,
        capability: str,
        limit: int = 10
    ) -> List[Agent]:
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (a:Agent)
                WHERE $capability IN a.capabilities
                AND a.status = 'active'
                RETURN a
                LIMIT $limit
            """, {"capability": capability, "limit": limit})
            return [Agent(**dict(record["a"])) async for record in result]

    async def create_supervision_relationship(
        self,
        supervisor_id: str,
        worker_id: str
    ):
        async with self.driver.session() as session:
            await session.run("""
                MATCH (s:Agent {id: $supervisor_id})
                MATCH (w:Agent {id: $worker_id})
                MERGE (s)-[:SUPERVISES]->(w)
            """, {
                "supervisor_id": supervisor_id,
                "worker_id": worker_id
            })

    async def get_agent_hierarchy(self, agent_id: str) -> Dict:
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (a:Agent {id: $id})
                OPTIONAL MATCH (a)-[:SUPERVISES*]->(subordinate:Agent)
                OPTIONAL MATCH (supervisor:Agent)-[:SUPERVISES*]->(a)
                RETURN a,
                       collect(DISTINCT subordinate) as subordinates,
                       collect(DISTINCT supervisor) as supervisors
            """, {"id": agent_id})
            record = await result.single()
            return {
                "agent": dict(record["a"]),
                "subordinates": [dict(s) for s in record["subordinates"]],
                "supervisors": [dict(s) for s in record["supervisors"]]
            }
```

### Knowledge Graph Operations

```python
class KnowledgeGraphStore:
    def __init__(self, driver):
        self.driver = driver

    async def add_knowledge(
        self,
        agent_id: str,
        concept: str,
        description: str,
        embedding: List[float] = None
    ):
        async with self.driver.session() as session:
            await session.run("""
                MATCH (a:Agent {id: $agent_id})
                MERGE (c:Concept {name: $concept})
                ON CREATE SET
                    c.id = randomUUID(),
                    c.description = $description,
                    c.embedding = $embedding,
                    c.created_at = datetime()
                MERGE (a)-[:KNOWS_ABOUT {learned_at: datetime()}]->(c)
            """, {
                "agent_id": agent_id,
                "concept": concept,
                "description": description,
                "embedding": embedding
            })

    async def find_related_concepts(
        self,
        concept_name: str,
        depth: int = 2
    ) -> List[Dict]:
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (c:Concept {name: $concept_name})
                MATCH path = (c)-[:RELATES_TO*1..$depth]-(related:Concept)
                RETURN DISTINCT related, length(path) as distance
                ORDER BY distance
            """, {"concept_name": concept_name, "depth": depth})
            return [
                {"concept": dict(r["related"]), "distance": r["distance"]}
                async for r in result
            ]

    async def vector_similarity_search(
        self,
        embedding: List[float],
        limit: int = 10
    ) -> List[Dict]:
        """Find similar concepts using vector similarity"""
        async with self.driver.session() as session:
            # Using Neo4j's vector index (requires Neo4j 5.x)
            result = await session.run("""
                CALL db.index.vector.queryNodes(
                    'concept_embeddings',
                    $limit,
                    $embedding
                ) YIELD node, score
                RETURN node.name as name,
                       node.description as description,
                       score
            """, {"embedding": embedding, "limit": limit})
            return [dict(r) async for r in result]

    async def get_agent_knowledge_context(
        self,
        agent_id: str,
        query_embedding: List[float],
        limit: int = 5
    ) -> str:
        """Build context from agent's knowledge graph"""
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (a:Agent {id: $agent_id})-[:KNOWS_ABOUT]->(c:Concept)
                WITH c, gds.similarity.cosine($embedding, c.embedding) AS score
                ORDER BY score DESC
                LIMIT $limit
                RETURN c.name as concept, c.description as description, score
            """, {
                "agent_id": agent_id,
                "embedding": query_embedding,
                "limit": limit
            })

            context_parts = []
            async for record in result:
                context_parts.append(
                    f"- {record['concept']}: {record['description']}"
                )

            return "\n".join(context_parts)
```

### Task Dependency Graph

```python
class TaskGraphStore:
    async def create_task(self, task: dict) -> str:
        async with self.driver.session() as session:
            result = await session.run("""
                CREATE (t:Task {
                    id: randomUUID(),
                    type: $type,
                    description: $description,
                    status: 'pending',
                    priority: $priority,
                    created_at: datetime()
                })
                RETURN t.id as id
            """, task)
            record = await result.single()
            return record["id"]

    async def add_dependency(
        self,
        task_id: str,
        depends_on_id: str
    ):
        async with self.driver.session() as session:
            await session.run("""
                MATCH (t:Task {id: $task_id})
                MATCH (dep:Task {id: $depends_on_id})
                MERGE (t)-[:DEPENDS_ON]->(dep)
            """, {"task_id": task_id, "depends_on_id": depends_on_id})

    async def get_ready_tasks(self, limit: int = 10) -> List[dict]:
        """Get tasks whose dependencies are all completed"""
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (t:Task {status: 'pending'})
                WHERE NOT EXISTS {
                    MATCH (t)-[:DEPENDS_ON]->(dep:Task)
                    WHERE dep.status <> 'completed'
                }
                RETURN t
                ORDER BY t.priority DESC
                LIMIT $limit
            """, {"limit": limit})
            return [dict(r["t"]) async for r in result]

    async def get_task_execution_order(
        self,
        root_task_id: str
    ) -> List[dict]:
        """Get topological order of tasks"""
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (root:Task {id: $root_task_id})
                MATCH path = (root)-[:DEPENDS_ON*0..]->(t:Task)
                WITH t, length(path) as depth
                RETURN DISTINCT t, depth
                ORDER BY depth DESC
            """, {"root_task_id": root_task_id})
            return [
                {"task": dict(r["t"]), "depth": r["depth"]}
                async for r in result
            ]
```

## Query Patterns

### Common Cypher Queries

```cypher
-- Find shortest path between two agents
MATCH path = shortestPath(
  (a:Agent {id: $from_agent})-[:SUPERVISES|DELEGATES_TO*]-(b:Agent {id: $to_agent})
)
RETURN path;

-- Agent performance summary
MATCH (a:Agent {id: $agent_id})
OPTIONAL MATCH (a)-[:COMPLETED]->(t:Task)
WITH a, count(t) as completed_tasks,
     avg(duration.between(t.created_at, t.completed_at).minutes) as avg_duration
RETURN a.name, completed_tasks, avg_duration;

-- Knowledge graph exploration
MATCH (start:Concept {name: $concept})
CALL apoc.path.subgraphAll(start, {
  relationshipFilter: 'RELATES_TO',
  maxLevel: 3
}) YIELD nodes, relationships
RETURN nodes, relationships;

-- Find experts for a topic
MATCH (c:Concept {name: $topic})
MATCH (a:Agent)-[k:KNOWS_ABOUT]->(c)
WHERE a.status = 'active'
RETURN a, k.confidence as expertise_level
ORDER BY expertise_level DESC
LIMIT 5;
```

## Deployment

### Docker Compose

```yaml
services:
  neo4j:
    image: neo4j:5.15-enterprise
    ports:
      - "7474:7474"  # HTTP
      - "7687:7687"  # Bolt
    environment:
      - NEO4J_AUTH=neo4j/password
      - NEO4J_PLUGINS=["apoc", "graph-data-science"]
      - NEO4J_dbms_security_procedures_unrestricted=apoc.*,gds.*
    volumes:
      - neo4j-data:/data

volumes:
  neo4j-data:
```

## Summary

| Feature | Use Case | Query Pattern |
|---------|----------|---------------|
| Agent Relationships | Hierarchy management | MATCH path patterns |
| Knowledge Graph | Agent memory/context | Vector similarity |
| Task Dependencies | Workflow ordering | Topological sort |
| Entity Extraction | Domain knowledge | Property graphs |
