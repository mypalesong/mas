---
sidebar_position: 3
title: Agent Knowledge Graph
description: Building knowledge graphs for agent memory and reasoning
---

# Agent Knowledge Graph

## Knowledge Representation

### Knowledge Graph Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Agent Knowledge Graph System                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                        Knowledge Ingestion                           │   │
│  │                                                                      │   │
│  │   Documents    Conversations    Web Data    Structured Data         │   │
│  │       │             │              │              │                  │   │
│  │       └─────────────┴──────────────┴──────────────┘                  │   │
│  │                          │                                           │   │
│  │                    ┌─────▼─────┐                                    │   │
│  │                    │  Entity   │                                    │   │
│  │                    │Extraction │                                    │   │
│  │                    └─────┬─────┘                                    │   │
│  └──────────────────────────┼──────────────────────────────────────────┘   │
│                             │                                               │
│  ┌──────────────────────────▼──────────────────────────────────────────┐   │
│  │                      Knowledge Graph                                 │   │
│  │                                                                      │   │
│  │   ┌─────────┐     ┌─────────┐     ┌─────────┐     ┌─────────┐      │   │
│  │   │ Entity  │────►│ Concept │────►│  Fact   │────►│ Source  │      │   │
│  │   └─────────┘     └─────────┘     └─────────┘     └─────────┘      │   │
│  │        │               │               │                            │   │
│  │        └───────────────┴───────────────┘                            │   │
│  │                        │                                            │   │
│  │                 ┌──────▼──────┐                                     │   │
│  │                 │  Embedding  │                                     │   │
│  │                 │   Vector    │                                     │   │
│  │                 └─────────────┘                                     │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Schema Design

### Knowledge Node Types

```cypher
// Entity: Named entities (people, organizations, products)
(:Entity {
  id: STRING,
  name: STRING,
  type: STRING,         // 'person', 'organization', 'product', 'location'
  properties: MAP,
  embedding: [FLOAT],
  created_at: DATETIME,
  updated_at: DATETIME,
  confidence: FLOAT
})

// Concept: Abstract ideas and topics
(:Concept {
  id: STRING,
  name: STRING,
  definition: STRING,
  embedding: [FLOAT],
  domain: STRING,       // 'technology', 'business', 'science'
  abstraction_level: INTEGER
})

// Fact: Assertions about entities
(:Fact {
  id: STRING,
  statement: STRING,
  confidence: FLOAT,
  source_id: STRING,
  extracted_at: DATETIME,
  valid_from: DATETIME,
  valid_until: DATETIME
})

// Source: Origin of knowledge
(:Source {
  id: STRING,
  type: STRING,         // 'document', 'conversation', 'api', 'web'
  uri: STRING,
  retrieved_at: DATETIME,
  reliability_score: FLOAT
})
```

### Relationship Schema

```cypher
// Entity relationships
(:Entity)-[:RELATED_TO {type: STRING, confidence: FLOAT}]->(:Entity)
(:Entity)-[:INSTANCE_OF]->(:Concept)
(:Entity)-[:HAS_ATTRIBUTE {key: STRING, value: STRING}]->(:Attribute)

// Concept relationships
(:Concept)-[:IS_A]->(:Concept)           // Taxonomy
(:Concept)-[:PART_OF]->(:Concept)        // Mereology
(:Concept)-[:RELATED_TO]->(:Concept)     // Association

// Fact relationships
(:Fact)-[:ABOUT]->(:Entity)
(:Fact)-[:SOURCED_FROM]->(:Source)
(:Fact)-[:SUPPORTS]->(:Fact)
(:Fact)-[:CONTRADICTS]->(:Fact)

// Agent knowledge
(:Agent)-[:KNOWS]->(:Fact)
(:Agent)-[:LEARNED_FROM]->(:Source)
(:Agent)-[:EXPERTISE_IN {level: FLOAT}]->(:Concept)
```

## Python Implementation

### Knowledge Graph Client

```python
from dataclasses import dataclass
from typing import List, Dict, Optional, Tuple
from neo4j import AsyncGraphDatabase
from openai import AsyncOpenAI
import numpy as np
from datetime import datetime
import hashlib

@dataclass
class Entity:
    name: str
    entity_type: str
    properties: Dict = None
    embedding: List[float] = None
    confidence: float = 1.0

@dataclass
class Concept:
    name: str
    definition: str
    domain: str = "general"
    embedding: List[float] = None

@dataclass
class Fact:
    statement: str
    subject: str
    predicate: str
    object: str
    confidence: float = 1.0
    source_id: str = None

class AgentKnowledgeGraph:
    def __init__(
        self,
        neo4j_uri: str,
        neo4j_auth: Tuple[str, str],
        openai_api_key: str
    ):
        self.driver = AsyncGraphDatabase.driver(neo4j_uri, auth=neo4j_auth)
        self.openai = AsyncOpenAI(api_key=openai_api_key)
        self.embedding_model = "text-embedding-3-small"

    async def close(self):
        await self.driver.close()

    async def get_embedding(self, text: str) -> List[float]:
        """Generate embedding for text"""
        response = await self.openai.embeddings.create(
            model=self.embedding_model,
            input=text
        )
        return response.data[0].embedding

    async def add_entity(
        self,
        agent_id: str,
        entity: Entity,
        source_id: str = None
    ) -> str:
        """Add entity to knowledge graph"""
        if entity.embedding is None:
            entity.embedding = await self.get_embedding(
                f"{entity.name} {entity.entity_type}"
            )

        entity_id = hashlib.md5(
            f"{entity.name}:{entity.entity_type}".encode()
        ).hexdigest()

        async with self.driver.session() as session:
            await session.run("""
                MERGE (e:Entity {id: $id})
                ON CREATE SET
                    e.name = $name,
                    e.type = $type,
                    e.properties = $properties,
                    e.embedding = $embedding,
                    e.confidence = $confidence,
                    e.created_at = datetime()
                ON MATCH SET
                    e.updated_at = datetime(),
                    e.confidence = CASE
                        WHEN e.confidence < $confidence THEN $confidence
                        ELSE e.confidence
                    END

                WITH e
                MATCH (a:Agent {id: $agent_id})
                MERGE (a)-[:KNOWS_ENTITY]->(e)

                WITH e
                FOREACH (_ IN CASE WHEN $source_id IS NOT NULL THEN [1] ELSE [] END |
                    MERGE (s:Source {id: $source_id})
                    MERGE (e)-[:SOURCED_FROM]->(s)
                )
            """, {
                "id": entity_id,
                "name": entity.name,
                "type": entity.entity_type,
                "properties": entity.properties or {},
                "embedding": entity.embedding,
                "confidence": entity.confidence,
                "agent_id": agent_id,
                "source_id": source_id
            })

        return entity_id

    async def add_concept(
        self,
        agent_id: str,
        concept: Concept,
        expertise_level: float = 0.5
    ) -> str:
        """Add concept to knowledge graph"""
        if concept.embedding is None:
            concept.embedding = await self.get_embedding(
                f"{concept.name}: {concept.definition}"
            )

        concept_id = hashlib.md5(concept.name.lower().encode()).hexdigest()

        async with self.driver.session() as session:
            await session.run("""
                MERGE (c:Concept {id: $id})
                ON CREATE SET
                    c.name = $name,
                    c.definition = $definition,
                    c.domain = $domain,
                    c.embedding = $embedding,
                    c.created_at = datetime()

                WITH c
                MATCH (a:Agent {id: $agent_id})
                MERGE (a)-[e:EXPERTISE_IN]->(c)
                SET e.level = $expertise_level
            """, {
                "id": concept_id,
                "name": concept.name,
                "definition": concept.definition,
                "domain": concept.domain,
                "embedding": concept.embedding,
                "agent_id": agent_id,
                "expertise_level": expertise_level
            })

        return concept_id

    async def add_fact(
        self,
        agent_id: str,
        fact: Fact
    ) -> str:
        """Add fact to knowledge graph"""
        fact_id = hashlib.md5(
            f"{fact.subject}:{fact.predicate}:{fact.object}".encode()
        ).hexdigest()

        async with self.driver.session() as session:
            await session.run("""
                MERGE (f:Fact {id: $id})
                ON CREATE SET
                    f.statement = $statement,
                    f.subject = $subject,
                    f.predicate = $predicate,
                    f.object = $object,
                    f.confidence = $confidence,
                    f.extracted_at = datetime()

                WITH f
                MATCH (a:Agent {id: $agent_id})
                MERGE (a)-[:KNOWS]->(f)

                WITH f
                FOREACH (_ IN CASE WHEN $source_id IS NOT NULL THEN [1] ELSE [] END |
                    MERGE (s:Source {id: $source_id})
                    MERGE (f)-[:SOURCED_FROM]->(s)
                )
            """, {
                "id": fact_id,
                "statement": fact.statement,
                "subject": fact.subject,
                "predicate": fact.predicate,
                "object": fact.object,
                "confidence": fact.confidence,
                "agent_id": agent_id,
                "source_id": fact.source_id
            })

        return fact_id

    async def semantic_search(
        self,
        query: str,
        agent_id: str = None,
        limit: int = 10,
        node_types: List[str] = None
    ) -> List[Dict]:
        """Search knowledge graph semantically"""
        query_embedding = await self.get_embedding(query)

        # Default to all searchable types
        if node_types is None:
            node_types = ["Entity", "Concept", "Fact"]

        results = []

        async with self.driver.session() as session:
            for node_type in node_types:
                cypher = f"""
                    CALL db.index.vector.queryNodes(
                        '{node_type.lower()}_embeddings',
                        $limit,
                        $embedding
                    ) YIELD node, score
                    {"MATCH (a:Agent {id: $agent_id})-[]-(node)" if agent_id else ""}
                    RETURN node, score, labels(node) as labels
                    ORDER BY score DESC
                """

                params = {
                    "embedding": query_embedding,
                    "limit": limit
                }
                if agent_id:
                    params["agent_id"] = agent_id

                result = await session.run(cypher, params)
                async for record in result:
                    results.append({
                        "node": dict(record["node"]),
                        "score": record["score"],
                        "type": record["labels"][0]
                    })

        # Sort all results by score
        results.sort(key=lambda x: x["score"], reverse=True)
        return results[:limit]

    async def get_context_for_query(
        self,
        agent_id: str,
        query: str,
        max_tokens: int = 2000
    ) -> str:
        """Build context string from relevant knowledge"""
        results = await self.semantic_search(
            query=query,
            agent_id=agent_id,
            limit=20
        )

        context_parts = []
        current_tokens = 0

        for result in results:
            node = result["node"]
            node_type = result["type"]

            if node_type == "Entity":
                text = f"Entity: {node['name']} ({node['type']})"
                if node.get('properties'):
                    text += f" - {node['properties']}"
            elif node_type == "Concept":
                text = f"Concept: {node['name']} - {node['definition']}"
            elif node_type == "Fact":
                text = f"Fact: {node['statement']} (confidence: {node['confidence']})"
            else:
                continue

            # Rough token estimate
            text_tokens = len(text.split()) * 1.3
            if current_tokens + text_tokens > max_tokens:
                break

            context_parts.append(text)
            current_tokens += text_tokens

        return "\n".join(context_parts)

    async def find_related_entities(
        self,
        entity_id: str,
        depth: int = 2,
        relationship_types: List[str] = None
    ) -> List[Dict]:
        """Find entities related to a given entity"""
        rel_filter = ""
        if relationship_types:
            rel_types = "|".join(relationship_types)
            rel_filter = f"[:{rel_types}*1..{depth}]"
        else:
            rel_filter = f"[*1..{depth}]"

        async with self.driver.session() as session:
            result = await session.run(f"""
                MATCH (start:Entity {{id: $entity_id}})
                MATCH path = (start)-{rel_filter}-(related)
                WHERE related:Entity OR related:Concept
                RETURN DISTINCT related,
                       length(path) as distance,
                       [r in relationships(path) | type(r)] as relationship_chain
                ORDER BY distance
                LIMIT 50
            """, {"entity_id": entity_id})

            return [
                {
                    "node": dict(record["related"]),
                    "distance": record["distance"],
                    "path": record["relationship_chain"]
                }
                async for record in result
            ]
```

## Usage Example

```python
async def build_agent_knowledge():
    kg = AgentKnowledgeGraph(
        neo4j_uri="bolt://localhost:7687",
        neo4j_auth=("neo4j", "password"),
        openai_api_key="your-api-key"
    )

    agent_id = "research-agent-001"

    # Add entities
    await kg.add_entity(agent_id, Entity(
        name="LangGraph",
        entity_type="framework",
        properties={"language": "Python", "purpose": "agent orchestration"}
    ))

    # Add concepts
    await kg.add_concept(agent_id, Concept(
        name="Multi-Agent Systems",
        definition="Systems composed of multiple interacting agents",
        domain="artificial_intelligence"
    ), expertise_level=0.8)

    # Add facts
    await kg.add_fact(agent_id, Fact(
        statement="LangGraph uses directed graphs for agent workflows",
        subject="LangGraph",
        predicate="uses",
        object="directed graphs",
        confidence=0.95
    ))

    # Query knowledge
    context = await kg.get_context_for_query(
        agent_id,
        "How do multi-agent systems work?"
    )
    print(context)

    await kg.close()
```

## Summary

| Component | Purpose | Query Pattern |
|-----------|---------|---------------|
| Entity | Named things | Vector similarity |
| Concept | Abstract ideas | Taxonomy traversal |
| Fact | Assertions | Confidence ranking |
| Source | Provenance | Reliability scoring |
