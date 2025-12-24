---
sidebar_position: 2
title: Graph Modeling
description: Designing graph schemas for multi-agent systems
---

# Graph Modeling for MAS

## Property Graph Model

### Core Node Types

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    MAS Property Graph Schema                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌──────────────┐          ┌──────────────┐          ┌──────────────┐     │
│   │    Agent     │          │     Task     │          │   Message    │     │
│   │──────────────│          │──────────────│          │──────────────│     │
│   │ id: STRING   │          │ id: STRING   │          │ id: STRING   │     │
│   │ name: STRING │          │ type: STRING │          │ content: TEXT│     │
│   │ type: STRING │          │ status: STR  │          │ timestamp: DT│     │
│   │ capabilities │          │ priority: INT│          │ role: STRING │     │
│   │ config: MAP  │          │ metadata: MAP│          │ tokens: INT  │     │
│   └──────────────┘          └──────────────┘          └──────────────┘     │
│                                                                              │
│   ┌──────────────┐          ┌──────────────┐          ┌──────────────┐     │
│   │   Session    │          │   Workflow   │          │   Concept    │     │
│   │──────────────│          │──────────────│          │──────────────│     │
│   │ id: STRING   │          │ id: STRING   │          │ name: STRING │     │
│   │ started: DT  │          │ name: STRING │          │ embedding: [] │     │
│   │ ended: DT    │          │ status: STR  │          │ description  │     │
│   │ context: MAP │          │ config: MAP  │          │ created: DT  │     │
│   └──────────────┘          └──────────────┘          └──────────────┘     │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Relationship Types

### Agent Relationships

```cypher
// Hierarchical relationships
(:Agent)-[:SUPERVISES]->(:Agent)
(:Agent)-[:REPORTS_TO]->(:Agent)
(:Agent)-[:DELEGATES_TO]->(:Agent)

// Communication relationships
(:Agent)-[:SENDS_MESSAGE]->(:Message)
(:Message)-[:RECEIVED_BY]->(:Agent)
(:Agent)-[:COMMUNICATES_WITH]->(:Agent)

// Task relationships
(:Agent)-[:ASSIGNED_TO]->(:Task)
(:Agent)-[:COMPLETED]->(:Task)
(:Agent)-[:CREATED]->(:Task)

// Knowledge relationships
(:Agent)-[:KNOWS_ABOUT]->(:Concept)
(:Agent)-[:SPECIALIZES_IN]->(:Concept)
```

### Schema Definition

```cypher
// Create constraints
CREATE CONSTRAINT agent_id IF NOT EXISTS
FOR (a:Agent) REQUIRE a.id IS UNIQUE;

CREATE CONSTRAINT task_id IF NOT EXISTS
FOR (t:Task) REQUIRE t.id IS UNIQUE;

CREATE CONSTRAINT session_id IF NOT EXISTS
FOR (s:Session) REQUIRE s.id IS UNIQUE;

CREATE CONSTRAINT workflow_id IF NOT EXISTS
FOR (w:Workflow) REQUIRE w.id IS UNIQUE;

// Create indexes for performance
CREATE INDEX agent_type IF NOT EXISTS
FOR (a:Agent) ON (a.type);

CREATE INDEX task_status IF NOT EXISTS
FOR (t:Task) ON (t.status);

CREATE INDEX message_timestamp IF NOT EXISTS
FOR (m:Message) ON (m.timestamp);

// Vector index for semantic search
CREATE VECTOR INDEX concept_embeddings IF NOT EXISTS
FOR (c:Concept) ON (c.embedding)
OPTIONS {indexConfig: {
  `vector.dimensions`: 1536,
  `vector.similarity_function`: 'cosine'
}};
```

## Graph Design Patterns

### Conversation Thread Pattern

```cypher
// Model conversation as linked messages
(:Session)-[:HAS_MESSAGE]->(m1:Message)-[:FOLLOWED_BY]->(m2:Message)
                                        -[:FOLLOWED_BY]->(m3:Message)

// Query conversation thread
MATCH (s:Session {id: $session_id})-[:HAS_MESSAGE]->(first:Message)
WHERE NOT (first)<-[:FOLLOWED_BY]-()
MATCH path = (first)-[:FOLLOWED_BY*0..]->(m:Message)
RETURN m ORDER BY length(path)
```

### Task Dependency Graph

```cypher
// Model task dependencies
(:Task)-[:DEPENDS_ON]->(:Task)
(:Task)-[:BLOCKS]->(:Task)
(:Task)-[:SUBTASK_OF]->(:Task)

// Find execution order (topological sort)
MATCH (t:Task {workflow_id: $workflow_id})
OPTIONAL MATCH (t)-[:DEPENDS_ON*]->(dep:Task)
WITH t, count(dep) as depth
RETURN t ORDER BY depth DESC
```

### Agent Hierarchy Pattern

```cypher
// Hierarchical agent structure
CREATE (supervisor:Agent {
  id: 'supervisor-001',
  name: 'Supervisor Agent',
  type: 'supervisor',
  capabilities: ['coordinate', 'delegate', 'evaluate']
})

CREATE (worker1:Agent {
  id: 'worker-001',
  name: 'Research Worker',
  type: 'worker',
  capabilities: ['research', 'summarize']
})

CREATE (worker2:Agent {
  id: 'worker-002',
  name: 'Analysis Worker',
  type: 'worker',
  capabilities: ['analyze', 'visualize']
})

CREATE (supervisor)-[:SUPERVISES]->(worker1)
CREATE (supervisor)-[:SUPERVISES]->(worker2)
```

## Python Graph Builder

```python
from dataclasses import dataclass, field
from typing import List, Dict, Optional
from neo4j import AsyncGraphDatabase
import uuid

@dataclass
class GraphNode:
    label: str
    properties: Dict
    id: str = field(default_factory=lambda: str(uuid.uuid4()))

@dataclass
class GraphRelationship:
    from_node: str
    to_node: str
    rel_type: str
    properties: Dict = field(default_factory=dict)

class MASGraphBuilder:
    def __init__(self, driver):
        self.driver = driver
        self.nodes: List[GraphNode] = []
        self.relationships: List[GraphRelationship] = []

    def add_agent(
        self,
        name: str,
        agent_type: str,
        capabilities: List[str],
        config: Dict = None
    ) -> str:
        node = GraphNode(
            label="Agent",
            properties={
                "name": name,
                "type": agent_type,
                "capabilities": capabilities,
                "config": config or {},
                "status": "active"
            }
        )
        self.nodes.append(node)
        return node.id

    def add_task(
        self,
        task_type: str,
        description: str,
        priority: int = 1,
        metadata: Dict = None
    ) -> str:
        node = GraphNode(
            label="Task",
            properties={
                "type": task_type,
                "description": description,
                "priority": priority,
                "status": "pending",
                "metadata": metadata or {}
            }
        )
        self.nodes.append(node)
        return node.id

    def add_supervision(self, supervisor_id: str, worker_id: str):
        self.relationships.append(GraphRelationship(
            from_node=supervisor_id,
            to_node=worker_id,
            rel_type="SUPERVISES"
        ))

    def add_task_dependency(self, task_id: str, depends_on_id: str):
        self.relationships.append(GraphRelationship(
            from_node=task_id,
            to_node=depends_on_id,
            rel_type="DEPENDS_ON"
        ))

    async def build(self):
        """Persist graph to Neo4j"""
        async with self.driver.session() as session:
            # Create nodes
            for node in self.nodes:
                await session.run(f"""
                    CREATE (n:{node.label} $props)
                """, {"props": {"id": node.id, **node.properties}})

            # Create relationships
            for rel in self.relationships:
                await session.run(f"""
                    MATCH (a {{id: $from_id}})
                    MATCH (b {{id: $to_id}})
                    CREATE (a)-[r:{rel.rel_type} $props]->(b)
                """, {
                    "from_id": rel.from_node,
                    "to_id": rel.to_node,
                    "props": rel.properties
                })

# Usage
async def create_agent_team():
    driver = AsyncGraphDatabase.driver(
        "bolt://localhost:7687",
        auth=("neo4j", "password")
    )

    builder = MASGraphBuilder(driver)

    # Create agents
    supervisor = builder.add_agent(
        "Coordinator",
        "supervisor",
        ["coordinate", "evaluate"]
    )

    researcher = builder.add_agent(
        "Researcher",
        "worker",
        ["research", "summarize"]
    )

    analyst = builder.add_agent(
        "Analyst",
        "worker",
        ["analyze", "report"]
    )

    # Create relationships
    builder.add_supervision(supervisor, researcher)
    builder.add_supervision(supervisor, analyst)

    # Create tasks
    task1 = builder.add_task("research", "Gather market data", priority=2)
    task2 = builder.add_task("analysis", "Analyze trends", priority=1)
    builder.add_task_dependency(task2, task1)

    await builder.build()
    await driver.close()
```

## Query Patterns

### Find Available Workers

```cypher
MATCH (s:Agent {type: 'supervisor', id: $supervisor_id})
      -[:SUPERVISES]->(w:Agent {status: 'active'})
WHERE NOT EXISTS {
  (w)-[:ASSIGNED_TO]->(:Task {status: 'in_progress'})
}
AND $capability IN w.capabilities
RETURN w
ORDER BY size((w)-[:COMPLETED]->()) DESC
LIMIT 5
```

### Task Progress Summary

```cypher
MATCH (w:Workflow {id: $workflow_id})-[:CONTAINS]->(t:Task)
WITH w,
     count(t) as total,
     sum(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as completed,
     sum(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
     sum(CASE WHEN t.status = 'failed' THEN 1 ELSE 0 END) as failed
RETURN w.name as workflow,
       total,
       completed,
       in_progress,
       failed,
       toFloat(completed) / total * 100 as progress_percent
```

## Summary

| Pattern | Use Case | Key Relationship |
|---------|----------|------------------|
| Agent Hierarchy | Team structure | SUPERVISES |
| Task Graph | Workflow dependencies | DEPENDS_ON |
| Conversation | Message history | FOLLOWED_BY |
| Knowledge | Agent expertise | KNOWS_ABOUT |
