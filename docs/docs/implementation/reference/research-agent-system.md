---
sidebar_position: 2
title: Research Agent System
description: Building a research-focused multi-agent system
---

# Research Agent System

## System Design

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     Research Agent System                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   User Query: "Research AI agents in healthcare"                            │
│        │                                                                     │
│        ▼                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                    Query Analyzer Agent                              │   │
│   │  • Parse query intent                                                │   │
│   │  • Identify research domains                                         │   │
│   │  • Create research plan                                              │   │
│   └────────────────────────────┬────────────────────────────────────────┘   │
│                                │                                             │
│                ┌───────────────┼───────────────┐                            │
│                ▼               ▼               ▼                            │
│   ┌────────────────┐ ┌────────────────┐ ┌────────────────┐                 │
│   │  Web Search    │ │  Academic      │ │  Knowledge     │                 │
│   │  Agent         │ │  Search Agent  │ │  Graph Agent   │                 │
│   └───────┬────────┘ └───────┬────────┘ └───────┬────────┘                 │
│           │                  │                  │                           │
│           └──────────────────┼──────────────────┘                           │
│                              │                                               │
│                              ▼                                               │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                    Synthesis Agent                                   │   │
│   │  • Combine findings                                                  │   │
│   │  • Identify patterns                                                 │   │
│   │  • Generate insights                                                 │   │
│   └────────────────────────────┬────────────────────────────────────────┘   │
│                                │                                             │
│                                ▼                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                    Report Generator                                  │   │
│   │  • Structure findings                                                │   │
│   │  • Add citations                                                     │   │
│   │  • Format output                                                     │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Implementation

### Research Agent Base

```python
# src/agents/research/base.py
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Dict, Any
from langchain_openai import ChatOpenAI

@dataclass
class ResearchFinding:
    content: str
    source: str
    relevance_score: float
    metadata: Dict[str, Any]

@dataclass
class ResearchContext:
    query: str
    domains: List[str]
    constraints: Dict[str, Any]

class ResearchAgent(ABC):
    def __init__(self, agent_id: str, model: str = "gpt-4"):
        self.agent_id = agent_id
        self.llm = ChatOpenAI(model=model)

    @abstractmethod
    async def search(self, context: ResearchContext) -> List[ResearchFinding]:
        pass

    @abstractmethod
    async def analyze(self, findings: List[ResearchFinding]) -> str:
        pass
```

### Web Search Agent

```python
# src/agents/research/web_search.py
from langchain_community.tools import DuckDuckGoSearchRun

class WebSearchAgent(ResearchAgent):
    def __init__(self, agent_id: str):
        super().__init__(agent_id)
        self.search_tool = DuckDuckGoSearchRun()

    async def search(self, context: ResearchContext) -> List[ResearchFinding]:
        findings = []

        # Generate search queries
        queries = await self._generate_queries(context.query, context.domains)

        for query in queries:
            results = self.search_tool.run(query)
            finding = ResearchFinding(
                content=results,
                source="web_search",
                relevance_score=0.8,
                metadata={"query": query}
            )
            findings.append(finding)

        return findings

    async def _generate_queries(self, query: str, domains: List[str]) -> List[str]:
        response = await self.llm.ainvoke([
            {"role": "system", "content": "Generate 3 search queries for research."},
            {"role": "user", "content": f"Topic: {query}\nDomains: {domains}"}
        ])
        return response.content.strip().split("\n")

    async def analyze(self, findings: List[ResearchFinding]) -> str:
        combined = "\n".join([f.content for f in findings])
        response = await self.llm.ainvoke([
            {"role": "system", "content": "Analyze and summarize research findings."},
            {"role": "user", "content": combined}
        ])
        return response.content
```

### Synthesis Agent

```python
# src/agents/research/synthesis.py
class SynthesisAgent(ResearchAgent):
    async def search(self, context: ResearchContext) -> List[ResearchFinding]:
        # Synthesis agent doesn't search, it combines
        return []

    async def synthesize(
        self,
        all_findings: Dict[str, List[ResearchFinding]]
    ) -> str:
        # Prepare context
        context_parts = []
        for source, findings in all_findings.items():
            context_parts.append(f"## From {source}:")
            for f in findings:
                context_parts.append(f"- {f.content[:500]}...")

        combined_context = "\n".join(context_parts)

        response = await self.llm.ainvoke([
            {"role": "system", "content": """You are a research synthesis expert.
            Combine findings from multiple sources into a coherent analysis.
            Identify:
            1. Common themes
            2. Contradictions
            3. Key insights
            4. Knowledge gaps"""},
            {"role": "user", "content": combined_context}
        ])

        return response.content

    async def analyze(self, findings: List[ResearchFinding]) -> str:
        return await self.synthesize({"combined": findings})
```

### Research Coordinator

```python
# src/agents/research/coordinator.py
from langgraph.graph import StateGraph, START, END

class ResearchCoordinator:
    def __init__(self):
        self.web_agent = WebSearchAgent("web-001")
        self.synthesis_agent = SynthesisAgent("synthesis-001")
        self.graph = self._build_graph()

    def _build_graph(self):
        graph = StateGraph(dict)

        graph.add_node("plan", self.plan_research)
        graph.add_node("web_search", self.execute_web_search)
        graph.add_node("synthesize", self.synthesize_findings)
        graph.add_node("generate_report", self.generate_report)

        graph.add_edge(START, "plan")
        graph.add_edge("plan", "web_search")
        graph.add_edge("web_search", "synthesize")
        graph.add_edge("synthesize", "generate_report")
        graph.add_edge("generate_report", END)

        return graph.compile()

    async def plan_research(self, state: dict) -> dict:
        context = ResearchContext(
            query=state["query"],
            domains=["technology", "healthcare"],
            constraints={}
        )
        return {**state, "context": context}

    async def execute_web_search(self, state: dict) -> dict:
        findings = await self.web_agent.search(state["context"])
        return {**state, "web_findings": findings}

    async def synthesize_findings(self, state: dict) -> dict:
        synthesis = await self.synthesis_agent.synthesize({
            "web": state["web_findings"]
        })
        return {**state, "synthesis": synthesis}

    async def generate_report(self, state: dict) -> dict:
        # Format as markdown report
        report = f"""# Research Report: {state['query']}

## Summary
{state['synthesis']}

## Sources
{self._format_sources(state['web_findings'])}
"""
        return {**state, "report": report}

    def _format_sources(self, findings: List[ResearchFinding]) -> str:
        return "\n".join([f"- {f.source}: {f.metadata}" for f in findings])

    async def research(self, query: str) -> str:
        result = await self.graph.ainvoke({"query": query})
        return result["report"]
```

## Summary

| Agent | Role | Output |
|-------|------|--------|
| Query Analyzer | Parse intent | Research plan |
| Web Search | Find sources | Findings |
| Synthesis | Combine data | Insights |
| Report Generator | Format output | Report |
