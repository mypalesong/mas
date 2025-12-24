---
sidebar_position: 1
title: Multi-Agent Orchestration
description: Reference architecture for orchestrating multiple agents
---

# Multi-Agent Orchestration

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                Multi-Agent Orchestration Architecture                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                         API Gateway                                  │   │
│   │                     (FastAPI + Auth)                                 │   │
│   └────────────────────────────┬────────────────────────────────────────┘   │
│                                │                                             │
│   ┌────────────────────────────▼────────────────────────────────────────┐   │
│   │                      Temporal Server                                 │   │
│   │                   (Workflow Orchestration)                           │   │
│   └────────────────────────────┬────────────────────────────────────────┘   │
│                                │                                             │
│   ┌────────────────────────────▼────────────────────────────────────────┐   │
│   │                      LangGraph Engine                                │   │
│   │                   (Agent Coordination)                               │   │
│   │                                                                      │   │
│   │   ┌───────────┐   ┌───────────┐   ┌───────────┐   ┌───────────┐    │   │
│   │   │Coordinator│──►│ Researcher│──►│  Analyst  │──►│  Writer   │    │   │
│   │   │   Agent   │   │   Agent   │   │   Agent   │   │   Agent   │    │   │
│   │   └───────────┘   └───────────┘   └───────────┘   └───────────┘    │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
│   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐                   │
│   │    Neo4j     │   │    Redis     │   │     OPA      │                   │
│   │  (Knowledge) │   │   (Cache)    │   │  (Policies)  │                   │
│   └──────────────┘   └──────────────┘   └──────────────┘                   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Complete Implementation

### Temporal Workflow

```python
# src/orchestration/workflows.py
from temporalio import workflow
from temporalio.common import RetryPolicy
from datetime import timedelta
from dataclasses import dataclass
from typing import List, Dict, Any

@dataclass
class ResearchRequest:
    topic: str
    depth: str = "comprehensive"
    output_format: str = "report"

@dataclass
class ResearchResult:
    findings: List[Dict[str, Any]]
    analysis: str
    report: str
    metadata: Dict[str, Any]

@workflow.defn
class MultiAgentResearchWorkflow:
    @workflow.run
    async def run(self, request: ResearchRequest) -> ResearchResult:
        # Phase 1: Research
        research_results = await workflow.execute_activity(
            "research_activity",
            request.topic,
            start_to_close_timeout=timedelta(minutes=10),
            retry_policy=RetryPolicy(maximum_attempts=3)
        )

        # Phase 2: Analysis (parallel)
        analysis_tasks = []
        for finding in research_results["findings"]:
            task = workflow.execute_activity(
                "analyze_activity",
                finding,
                start_to_close_timeout=timedelta(minutes=5)
            )
            analysis_tasks.append(task)

        analyses = await asyncio.gather(*analysis_tasks)

        # Phase 3: Synthesis
        synthesis = await workflow.execute_activity(
            "synthesize_activity",
            {"findings": research_results["findings"], "analyses": analyses},
            start_to_close_timeout=timedelta(minutes=5)
        )

        # Phase 4: Report Generation
        report = await workflow.execute_activity(
            "generate_report_activity",
            {"synthesis": synthesis, "format": request.output_format},
            start_to_close_timeout=timedelta(minutes=5)
        )

        return ResearchResult(
            findings=research_results["findings"],
            analysis=synthesis,
            report=report,
            metadata={"phases_completed": 4}
        )
```

### LangGraph Agent Coordinator

```python
# src/agents/coordinator.py
from typing import TypedDict, Annotated, List
import operator
from langgraph.graph import StateGraph, START, END
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, AIMessage

class CoordinatorState(TypedDict):
    messages: Annotated[List, operator.add]
    current_phase: str
    research_data: dict
    analysis_results: List[dict]
    final_output: str

class MultiAgentCoordinator:
    def __init__(self):
        self.llm = ChatOpenAI(model="gpt-4")
        self.graph = self._build_graph()

    def _build_graph(self) -> StateGraph:
        graph = StateGraph(CoordinatorState)

        # Add agent nodes
        graph.add_node("coordinator", self.coordinator_node)
        graph.add_node("researcher", self.researcher_node)
        graph.add_node("analyst", self.analyst_node)
        graph.add_node("writer", self.writer_node)

        # Define flow
        graph.add_edge(START, "coordinator")
        graph.add_conditional_edges(
            "coordinator",
            self.route_next_agent,
            {
                "research": "researcher",
                "analyze": "analyst",
                "write": "writer",
                "done": END
            }
        )
        graph.add_edge("researcher", "coordinator")
        graph.add_edge("analyst", "coordinator")
        graph.add_edge("writer", "coordinator")

        return graph.compile()

    async def coordinator_node(self, state: CoordinatorState) -> dict:
        """Coordinator decides next action"""
        response = await self.llm.ainvoke([
            {"role": "system", "content": """You are a coordinator agent.
            Based on the current state, decide what to do next:
            - 'research' if we need to gather information
            - 'analyze' if we have data to analyze
            - 'write' if analysis is complete and we need output
            - 'done' if the task is complete"""},
            *state["messages"]
        ])
        return {
            "messages": [AIMessage(content=response.content, name="coordinator")],
            "current_phase": self._extract_phase(response.content)
        }

    async def researcher_node(self, state: CoordinatorState) -> dict:
        """Research agent gathers information"""
        response = await self.llm.ainvoke([
            {"role": "system", "content": "You are a research specialist. Gather relevant information."},
            *state["messages"]
        ])
        return {
            "messages": [AIMessage(content=response.content, name="researcher")],
            "research_data": {"findings": response.content}
        }

    async def analyst_node(self, state: CoordinatorState) -> dict:
        """Analysis agent processes data"""
        response = await self.llm.ainvoke([
            {"role": "system", "content": "You are a data analyst. Analyze the research findings."},
            *state["messages"]
        ])
        return {
            "messages": [AIMessage(content=response.content, name="analyst")],
            "analysis_results": [{"analysis": response.content}]
        }

    async def writer_node(self, state: CoordinatorState) -> dict:
        """Writer agent generates final output"""
        response = await self.llm.ainvoke([
            {"role": "system", "content": "You are a technical writer. Generate a comprehensive report."},
            *state["messages"]
        ])
        return {
            "messages": [AIMessage(content=response.content, name="writer")],
            "final_output": response.content
        }

    def route_next_agent(self, state: CoordinatorState) -> str:
        return state.get("current_phase", "research")

    def _extract_phase(self, content: str) -> str:
        content_lower = content.lower()
        if "research" in content_lower:
            return "research"
        elif "analyze" in content_lower:
            return "analyze"
        elif "write" in content_lower:
            return "write"
        return "done"

    async def run(self, query: str) -> str:
        result = await self.graph.ainvoke({
            "messages": [HumanMessage(content=query)],
            "current_phase": "",
            "research_data": {},
            "analysis_results": [],
            "final_output": ""
        })
        return result["final_output"]
```

### API Integration

```python
# src/api/main.py
from fastapi import FastAPI, HTTPException
from temporalio.client import Client
from pydantic import BaseModel

app = FastAPI(title="Multi-Agent API")

class ResearchRequest(BaseModel):
    topic: str
    depth: str = "comprehensive"

@app.post("/research")
async def start_research(request: ResearchRequest):
    client = await Client.connect("localhost:7233")

    handle = await client.start_workflow(
        "MultiAgentResearchWorkflow",
        request.dict(),
        id=f"research-{uuid.uuid4()}",
        task_queue="mas-workers"
    )

    return {"workflow_id": handle.id}

@app.get("/research/{workflow_id}")
async def get_research_status(workflow_id: str):
    client = await Client.connect("localhost:7233")
    handle = client.get_workflow_handle(workflow_id)

    try:
        result = await handle.result()
        return {"status": "completed", "result": result}
    except Exception:
        return {"status": "running"}
```

## Summary

| Component | Role | Technology |
|-----------|------|------------|
| API | Entry point | FastAPI |
| Orchestration | Workflow | Temporal |
| Coordination | Agent flow | LangGraph |
| Storage | Knowledge | Neo4j |
