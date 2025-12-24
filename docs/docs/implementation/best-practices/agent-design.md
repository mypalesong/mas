---
sidebar_position: 1
title: Agent Design
description: Best practices for designing agents
---

# Agent Design Best Practices

## Single Responsibility

Each agent should have one clear purpose.

```python
# Good: Focused agent
class ResearchAgent:
    """Gathers information from various sources"""

    async def search(self, query: str) -> List[Finding]:
        pass

# Bad: Multi-purpose agent
class DoEverythingAgent:
    """Researches, analyzes, writes, and deploys"""
    pass
```

## Stateless Design

Agents should be stateless for scalability.

```python
# Good: State passed in
class StatelessAgent:
    async def process(self, state: AgentState) -> AgentState:
        # Process and return new state
        return new_state

# Bad: Internal state
class StatefulAgent:
    def __init__(self):
        self.history = []  # Avoid this

    async def process(self, input: str):
        self.history.append(input)  # State leaks
```

## Clear Interfaces

Define explicit input/output contracts.

```python
from dataclasses import dataclass
from typing import List

@dataclass
class AgentInput:
    query: str
    context: dict
    constraints: dict

@dataclass
class AgentOutput:
    result: str
    confidence: float
    metadata: dict

class Agent:
    async def execute(self, input: AgentInput) -> AgentOutput:
        pass
```

## Error Handling

Handle failures gracefully.

```python
class ResilientAgent:
    async def execute(self, input: AgentInput) -> AgentOutput:
        try:
            result = await self._process(input)
            return AgentOutput(result=result, confidence=0.9, metadata={})
        except LLMTimeoutError:
            # Fallback behavior
            return AgentOutput(result="", confidence=0.0, metadata={"error": "timeout"})
        except Exception as e:
            logger.error(f"Agent failed: {e}")
            raise AgentExecutionError(str(e))
```

## Summary

| Principle | Benefit |
|-----------|---------|
| Single Responsibility | Maintainability |
| Stateless | Scalability |
| Clear Interfaces | Testability |
| Error Handling | Reliability |
