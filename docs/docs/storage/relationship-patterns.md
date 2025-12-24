---
sidebar_position: 4
title: Relationship Patterns
description: Graph relationship patterns for multi-agent systems
---

# Relationship Patterns

## Core Relationship Types

### Agent-to-Agent Relationships

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Agent Relationship Patterns                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   Hierarchical                    Peer-to-Peer                              │
│   ────────────                    ────────────                              │
│                                                                              │
│   ┌─────────┐                    ┌─────────┐     ┌─────────┐              │
│   │Supervisor│                   │ Agent A │◄───►│ Agent B │              │
│   └────┬────┘                    └────┬────┘     └────┬────┘              │
│        │ SUPERVISES                   │               │                    │
│   ┌────┴────┐                         │ COLLABORATES  │                    │
│   ▼         ▼                         └───────┬───────┘                    │
│ ┌───────┐ ┌───────┐                          ▼                            │
│ │Worker1│ │Worker2│                    ┌─────────┐                        │
│ └───────┘ └───────┘                    │ Agent C │                        │
│                                        └─────────┘                         │
│                                                                              │
│   Delegation                         Communication                          │
│   ──────────                         ─────────────                          │
│                                                                              │
│   ┌─────────┐  DELEGATES_TO         ┌─────────┐                           │
│   │ Agent A │─────────────────────►│ Agent B │                            │
│   └─────────┘                       └────┬────┘                            │
│        ▲                                  │                                 │
│        │ REPORTS_BACK                     │ SENDS_MESSAGE                  │
│        └──────────────────────────────────┘                                 │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Cypher Definitions

```cypher
// Hierarchical relationships
CREATE (supervisor:Agent)-[:SUPERVISES {
  since: datetime(),
  scope: ['research', 'analysis']
}]->(worker:Agent)

// Peer relationships
CREATE (agent1:Agent)-[:COLLABORATES_WITH {
  project_id: 'proj-001',
  started: datetime()
}]->(agent2:Agent)

// Delegation chain
CREATE (delegator:Agent)-[:DELEGATES_TO {
  task_id: 'task-001',
  delegated_at: datetime(),
  deadline: datetime()
}]->(delegate:Agent)

// Communication
CREATE (sender:Agent)-[:SENDS_MESSAGE {
  message_id: 'msg-001',
  sent_at: datetime(),
  channel: 'direct'
}]->(receiver:Agent)
```

## Task Relationship Patterns

### Task Lifecycle

```cypher
// Task creation and assignment
(:Agent)-[:CREATED]->(t:Task)
(:Agent)-[:ASSIGNED_TO]->(t:Task)
(:Agent)-[:COMPLETED]->(t:Task)
(:Agent)-[:FAILED]->(t:Task)

// Task dependencies
(t1:Task)-[:DEPENDS_ON]->(t2:Task)
(t1:Task)-[:BLOCKS]->(t2:Task)
(child:Task)-[:SUBTASK_OF]->(parent:Task)

// Task in workflow
(:Workflow)-[:CONTAINS]->(t:Task)
(t:Task)-[:NEXT]->(t2:Task)
```

### Workflow DAG Pattern

```cypher
// Create workflow with task DAG
CREATE (w:Workflow {
  id: 'research-workflow-001',
  name: 'Research Pipeline',
  status: 'active'
})

CREATE (t1:Task {id: 'gather', description: 'Gather data'})
CREATE (t2:Task {id: 'clean', description: 'Clean data'})
CREATE (t3:Task {id: 'analyze', description: 'Analyze data'})
CREATE (t4:Task {id: 'visualize', description: 'Visualize results'})
CREATE (t5:Task {id: 'report', description: 'Generate report'})

// Connect workflow
CREATE (w)-[:CONTAINS]->(t1)
CREATE (w)-[:CONTAINS]->(t2)
CREATE (w)-[:CONTAINS]->(t3)
CREATE (w)-[:CONTAINS]->(t4)
CREATE (w)-[:CONTAINS]->(t5)

// Define dependencies
CREATE (t2)-[:DEPENDS_ON]->(t1)
CREATE (t3)-[:DEPENDS_ON]->(t2)
CREATE (t4)-[:DEPENDS_ON]->(t3)
CREATE (t5)-[:DEPENDS_ON]->(t3)
CREATE (t5)-[:DEPENDS_ON]->(t4)

// Query execution order
MATCH (w:Workflow {id: 'research-workflow-001'})-[:CONTAINS]->(t:Task)
OPTIONAL MATCH (t)-[:DEPENDS_ON*]->(dep:Task)
WITH t, count(dep) as depth
RETURN t.id, t.description, depth
ORDER BY depth
```

## Knowledge Relationship Patterns

### Semantic Relationships

```cypher
// Taxonomy (IS-A hierarchy)
(:Concept {name: 'LangGraph'})-[:IS_A]->(:Concept {name: 'Agent Framework'})
(:Concept {name: 'Agent Framework'})-[:IS_A]->(:Concept {name: 'Software'})

// Mereology (PART-OF hierarchy)
(:Concept {name: 'StateGraph'})-[:PART_OF]->(:Concept {name: 'LangGraph'})
(:Concept {name: 'Node'})-[:PART_OF]->(:Concept {name: 'StateGraph'})

// Association
(:Concept)-[:RELATED_TO {strength: 0.8}]->(:Concept)
(:Entity)-[:SIMILAR_TO {score: 0.95}]->(:Entity)

// Temporal
(:Event)-[:PRECEDED_BY]->(:Event)
(:Event)-[:FOLLOWED_BY]->(:Event)
(:Fact)-[:SUPERSEDES]->(:Fact)
```

### Agent Knowledge Relationships

```cypher
// Knowledge acquisition
(:Agent)-[:KNOWS_ABOUT {
  confidence: 0.9,
  learned_at: datetime(),
  source: 'document-001'
}]->(:Concept)

// Expertise levels
(:Agent)-[:EXPERTISE_IN {
  level: 0.85,
  certified: true,
  years_experience: 2
}]->(:Domain)

// Memory relationships
(:Agent)-[:REMEMBERS {
  recall_strength: 0.7,
  last_accessed: datetime()
}]->(:Fact)
```

## Python Pattern Implementations

```python
from enum import Enum
from dataclasses import dataclass
from typing import List, Dict, Optional
from datetime import datetime

class RelationType(Enum):
    # Agent relationships
    SUPERVISES = "SUPERVISES"
    DELEGATES_TO = "DELEGATES_TO"
    COLLABORATES_WITH = "COLLABORATES_WITH"
    REPORTS_TO = "REPORTS_TO"

    # Task relationships
    ASSIGNED_TO = "ASSIGNED_TO"
    DEPENDS_ON = "DEPENDS_ON"
    BLOCKS = "BLOCKS"
    SUBTASK_OF = "SUBTASK_OF"

    # Knowledge relationships
    KNOWS_ABOUT = "KNOWS_ABOUT"
    IS_A = "IS_A"
    PART_OF = "PART_OF"
    RELATED_TO = "RELATED_TO"

@dataclass
class Relationship:
    from_id: str
    to_id: str
    rel_type: RelationType
    properties: Dict = None

class RelationshipManager:
    def __init__(self, driver):
        self.driver = driver

    async def create_relationship(
        self,
        relationship: Relationship
    ) -> bool:
        """Create a relationship between two nodes"""
        props = relationship.properties or {}
        props['created_at'] = datetime.utcnow().isoformat()

        async with self.driver.session() as session:
            result = await session.run(f"""
                MATCH (a {{id: $from_id}})
                MATCH (b {{id: $to_id}})
                MERGE (a)-[r:{relationship.rel_type.value}]->(b)
                SET r += $props
                RETURN r
            """, {
                "from_id": relationship.from_id,
                "to_id": relationship.to_id,
                "props": props
            })
            record = await result.single()
            return record is not None

    async def find_path(
        self,
        from_id: str,
        to_id: str,
        relationship_types: List[RelationType] = None,
        max_depth: int = 5
    ) -> Optional[List[Dict]]:
        """Find shortest path between nodes"""
        rel_filter = "*"
        if relationship_types:
            rel_types = "|".join(r.value for r in relationship_types)
            rel_filter = f":{rel_types}*"

        async with self.driver.session() as session:
            result = await session.run(f"""
                MATCH (start {{id: $from_id}})
                MATCH (end {{id: $to_id}})
                MATCH path = shortestPath((start)-[{rel_filter}..{max_depth}]-(end))
                RETURN [n IN nodes(path) | n.id] as node_ids,
                       [r IN relationships(path) | type(r)] as rel_types,
                       length(path) as distance
            """, {"from_id": from_id, "to_id": to_id})

            record = await result.single()
            if record:
                return {
                    "nodes": record["node_ids"],
                    "relationships": record["rel_types"],
                    "distance": record["distance"]
                }
            return None

    async def get_neighborhood(
        self,
        node_id: str,
        depth: int = 1,
        relationship_types: List[RelationType] = None
    ) -> Dict:
        """Get all nodes within N hops"""
        rel_filter = ""
        if relationship_types:
            rel_types = "|".join(r.value for r in relationship_types)
            rel_filter = f":{rel_types}"

        async with self.driver.session() as session:
            result = await session.run(f"""
                MATCH (center {{id: $node_id}})
                OPTIONAL MATCH (center)-[r{rel_filter}*1..{depth}]-(neighbor)
                WITH center, collect(DISTINCT neighbor) as neighbors,
                     collect(DISTINCT r) as relationships
                RETURN center, neighbors, relationships
            """, {"node_id": node_id})

            record = await result.single()
            return {
                "center": dict(record["center"]),
                "neighbors": [dict(n) for n in record["neighbors"] if n],
                "relationship_count": len(record["relationships"])
            }

    async def find_common_connections(
        self,
        node_id_1: str,
        node_id_2: str
    ) -> List[Dict]:
        """Find nodes connected to both input nodes"""
        async with self.driver.session() as session:
            result = await session.run("""
                MATCH (a {id: $id1})-[]-(common)-[]-(b {id: $id2})
                WHERE a <> b AND a <> common AND b <> common
                RETURN DISTINCT common,
                       [(a)-[r1]-(common) | type(r1)][0] as rel_to_a,
                       [(common)-[r2]-(b) | type(r2)][0] as rel_to_b
            """, {"id1": node_id_1, "id2": node_id_2})

            return [
                {
                    "node": dict(record["common"]),
                    "relationship_to_first": record["rel_to_a"],
                    "relationship_to_second": record["rel_to_b"]
                }
                async for record in result
            ]

    async def create_agent_hierarchy(
        self,
        supervisor_id: str,
        worker_ids: List[str]
    ):
        """Create supervision relationships"""
        for worker_id in worker_ids:
            await self.create_relationship(Relationship(
                from_id=supervisor_id,
                to_id=worker_id,
                rel_type=RelationType.SUPERVISES
            ))

    async def create_task_dag(
        self,
        workflow_id: str,
        tasks: List[Dict],
        dependencies: List[tuple]
    ):
        """Create task dependency graph"""
        async with self.driver.session() as session:
            # Create tasks
            for task in tasks:
                await session.run("""
                    MATCH (w:Workflow {id: $workflow_id})
                    CREATE (t:Task $task_props)
                    CREATE (w)-[:CONTAINS]->(t)
                """, {
                    "workflow_id": workflow_id,
                    "task_props": task
                })

            # Create dependencies
            for task_id, depends_on_id in dependencies:
                await session.run("""
                    MATCH (t1:Task {id: $task_id})
                    MATCH (t2:Task {id: $depends_on_id})
                    CREATE (t1)-[:DEPENDS_ON]->(t2)
                """, {
                    "task_id": task_id,
                    "depends_on_id": depends_on_id
                })
```

## Query Patterns

### Traversal Queries

```cypher
// Find all subordinates recursively
MATCH (s:Agent {id: $supervisor_id})-[:SUPERVISES*1..]->(subordinate:Agent)
RETURN subordinate;

// Find delegation chain
MATCH path = (origin:Agent {id: $agent_id})-[:DELEGATES_TO*]->(final:Agent)
WHERE NOT (final)-[:DELEGATES_TO]->()
RETURN path;

// Task execution order
MATCH (t:Task)
WHERE NOT EXISTS((t)-[:DEPENDS_ON]->(:Task {status: <> 'completed'}))
AND t.status = 'pending'
RETURN t ORDER BY t.priority DESC;
```

## Summary

| Pattern | Relationship | Use Case |
|---------|--------------|----------|
| Hierarchy | SUPERVISES | Team structure |
| Delegation | DELEGATES_TO | Task distribution |
| Collaboration | COLLABORATES_WITH | Peer work |
| Dependency | DEPENDS_ON | Task ordering |
| Taxonomy | IS_A | Concept classification |
| Mereology | PART_OF | Composition |
