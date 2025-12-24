---
sidebar_position: 1
title: Temporal Overview
description: Durable workflow orchestration with Temporal for Multi-Agent Systems
---

# Temporal Overview

## Introduction

Temporal is a durable execution platform that guarantees workflow completion even in the presence of failures. It's ideal for orchestrating complex multi-agent workflows that require reliability and observability.

## Why Temporal for MAS?

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Temporal for Multi-Agent Systems                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Challenges in MAS                    Temporal Solutions                     │
│  ─────────────────────                ──────────────────                     │
│                                                                              │
│  ┌─────────────────────┐              ┌─────────────────────┐               │
│  │ Long-running tasks  │  ────────►   │ Durable Execution   │               │
│  │ (hours/days)        │              │ Automatic resumption│               │
│  └─────────────────────┘              └─────────────────────┘               │
│                                                                              │
│  ┌─────────────────────┐              ┌─────────────────────┐               │
│  │ Failure recovery    │  ────────►   │ Event Sourcing      │               │
│  │ State reconstruction│              │ Replay from history │               │
│  └─────────────────────┘              └─────────────────────┘               │
│                                                                              │
│  ┌─────────────────────┐              ┌─────────────────────┐               │
│  │ Agent coordination  │  ────────►   │ Signals & Queries   │               │
│  │ Complex dependencies│              │ Child workflows     │               │
│  └─────────────────────┘              └─────────────────────┘               │
│                                                                              │
│  ┌─────────────────────┐              ┌─────────────────────┐               │
│  │ Visibility & Debug  │  ────────►   │ Temporal UI         │               │
│  │ What's happening?   │              │ Full history view   │               │
│  └─────────────────────┘              └─────────────────────┘               │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Core Concepts

### Workflows

Workflows are the central orchestration unit - they define the overall flow of agent interactions.

```python
from datetime import timedelta
from temporalio import workflow, activity
from temporalio.common import RetryPolicy

@workflow.defn
class AgentOrchestrationWorkflow:
    """Orchestrates multiple agents to complete a complex task"""

    def __init__(self):
        self.status = "initialized"
        self.results = {}

    @workflow.run
    async def run(self, task: str) -> dict:
        self.status = "running"

        # Step 1: Research Agent
        research_result = await workflow.execute_activity(
            research_activity,
            task,
            start_to_close_timeout=timedelta(minutes=10),
            retry_policy=RetryPolicy(
                maximum_attempts=3,
                initial_interval=timedelta(seconds=1),
                maximum_interval=timedelta(minutes=1)
            )
        )
        self.results["research"] = research_result

        # Step 2: Analysis Agent (depends on research)
        analysis_result = await workflow.execute_activity(
            analysis_activity,
            research_result,
            start_to_close_timeout=timedelta(minutes=15)
        )
        self.results["analysis"] = analysis_result

        # Step 3: Report Generation Agent
        report = await workflow.execute_activity(
            report_activity,
            {
                "research": research_result,
                "analysis": analysis_result
            },
            start_to_close_timeout=timedelta(minutes=5)
        )
        self.results["report"] = report

        self.status = "completed"
        return self.results

    @workflow.query
    def get_status(self) -> str:
        """Query current workflow status"""
        return self.status

    @workflow.query
    def get_results(self) -> dict:
        """Query current results"""
        return self.results

    @workflow.signal
    async def cancel_workflow(self):
        """Signal to cancel the workflow"""
        self.status = "cancelled"
        raise workflow.CancelledError("Cancelled by signal")
```

### Activities

Activities are the actual work units - they invoke agents and handle side effects.

```python
from temporalio import activity
from dataclasses import dataclass

@dataclass
class AgentConfig:
    model: str = "gpt-4"
    temperature: float = 0.7
    max_tokens: int = 4000

@activity.defn
async def research_activity(task: str) -> dict:
    """Activity that invokes research agent"""
    activity.logger.info(f"Starting research for: {task}")

    # Initialize agent
    agent = ResearchAgent(config=AgentConfig())

    # Execute with heartbeat for long-running tasks
    async def run_with_heartbeat():
        result = None
        async for chunk in agent.stream_research(task):
            activity.heartbeat(f"Processing: {len(chunk)} chars")
            result = chunk
        return result

    result = await run_with_heartbeat()

    activity.logger.info(f"Research completed: {len(result)} chars")
    return {"content": result, "agent": "research"}

@activity.defn
async def analysis_activity(research_data: dict) -> dict:
    """Activity that invokes analysis agent"""
    agent = AnalysisAgent(config=AgentConfig())

    # Heartbeat for progress tracking
    activity.heartbeat("Starting analysis")

    result = await agent.analyze(research_data["content"])

    return {"insights": result, "agent": "analysis"}

@activity.defn
async def report_activity(data: dict) -> str:
    """Activity that generates final report"""
    agent = ReportAgent(config=AgentConfig())

    report = await agent.generate_report(
        research=data["research"]["content"],
        analysis=data["analysis"]["insights"]
    )

    return report
```

### Workers

Workers host workflow and activity implementations.

```python
import asyncio
from temporalio.client import Client
from temporalio.worker import Worker

async def run_worker():
    # Connect to Temporal server
    client = await Client.connect("localhost:7233")

    # Create worker with workflows and activities
    worker = Worker(
        client,
        task_queue="agent-orchestration",
        workflows=[AgentOrchestrationWorkflow],
        activities=[
            research_activity,
            analysis_activity,
            report_activity
        ]
    )

    print("Worker started, waiting for tasks...")
    await worker.run()

if __name__ == "__main__":
    asyncio.run(run_worker())
```

## Temporal Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        Temporal Architecture                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   Client Application                                                         │
│   ┌─────────────────────────────────────────────────────────────┐           │
│   │  await client.execute_workflow(...)                          │           │
│   └─────────────────────────────────────────────────────────────┘           │
│                              │                                               │
│                              ▼                                               │
│   ┌─────────────────────────────────────────────────────────────┐           │
│   │                    Temporal Server                           │           │
│   │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐         │           │
│   │  │  Frontend   │  │   History   │  │  Matching   │         │           │
│   │  │  Service    │  │   Service   │  │   Service   │         │           │
│   │  └─────────────┘  └─────────────┘  └─────────────┘         │           │
│   │         │                │                │                  │           │
│   │         └────────────────┼────────────────┘                  │           │
│   │                          ▼                                   │           │
│   │              ┌─────────────────────┐                        │           │
│   │              │    Persistence      │                        │           │
│   │              │  (PostgreSQL/MySQL) │                        │           │
│   │              └─────────────────────┘                        │           │
│   └─────────────────────────────────────────────────────────────┘           │
│                              │                                               │
│          ┌───────────────────┼───────────────────┐                          │
│          ▼                   ▼                   ▼                          │
│   ┌─────────────┐     ┌─────────────┐     ┌─────────────┐                  │
│   │   Worker    │     │   Worker    │     │   Worker    │                  │
│   │  (Python)   │     │   (Python)  │     │    (Go)     │                  │
│   │             │     │             │     │             │                  │
│   │ Workflows   │     │ Activities  │     │ Activities  │                  │
│   │ Activities  │     │             │     │             │                  │
│   └─────────────┘     └─────────────┘     └─────────────┘                  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Client Usage

### Starting Workflows

```python
from temporalio.client import Client

async def start_agent_workflow():
    client = await Client.connect("localhost:7233")

    # Start workflow
    handle = await client.start_workflow(
        AgentOrchestrationWorkflow.run,
        "Research AI agent frameworks",
        id="workflow-123",
        task_queue="agent-orchestration"
    )

    print(f"Started workflow: {handle.id}")

    # Wait for result
    result = await handle.result()
    print(f"Result: {result}")

    return result

# With options
async def start_with_options():
    client = await Client.connect("localhost:7233")

    handle = await client.start_workflow(
        AgentOrchestrationWorkflow.run,
        "Complex task",
        id="workflow-456",
        task_queue="agent-orchestration",
        execution_timeout=timedelta(hours=1),
        run_timeout=timedelta(minutes=30),
        task_timeout=timedelta(minutes=5),
        retry_policy=RetryPolicy(maximum_attempts=3)
    )

    return handle
```

### Querying and Signaling

```python
async def interact_with_workflow():
    client = await Client.connect("localhost:7233")

    # Get handle to existing workflow
    handle = client.get_workflow_handle("workflow-123")

    # Query status
    status = await handle.query(AgentOrchestrationWorkflow.get_status)
    print(f"Status: {status}")

    # Query results
    results = await handle.query(AgentOrchestrationWorkflow.get_results)
    print(f"Current results: {results}")

    # Send signal
    await handle.signal(AgentOrchestrationWorkflow.cancel_workflow)
```

## Integration with Agent Frameworks

### LangGraph Integration

```python
from langgraph.graph import StateGraph
from temporalio import activity

# LangGraph workflow as Temporal activity
@activity.defn
async def run_langgraph_workflow(input_data: dict) -> dict:
    """Run LangGraph workflow within Temporal activity"""

    # Build LangGraph
    graph = StateGraph(AgentState)
    graph.add_node("research", research_node)
    graph.add_node("analyze", analyze_node)
    graph.add_edge("research", "analyze")

    app = graph.compile()

    # Heartbeat during execution
    activity.heartbeat("Starting LangGraph workflow")

    result = await app.ainvoke(input_data)

    return result
```

### AutoGen Integration

```python
import autogen
from temporalio import activity

@activity.defn
async def run_autogen_group_chat(task: str) -> str:
    """Run AutoGen group chat within Temporal activity"""

    # Create agents
    researcher = autogen.AssistantAgent(
        name="Researcher",
        llm_config=llm_config
    )

    analyst = autogen.AssistantAgent(
        name="Analyst",
        llm_config=llm_config
    )

    user_proxy = autogen.UserProxyAgent(
        name="Admin",
        human_input_mode="NEVER"
    )

    # Group chat
    group_chat = autogen.GroupChat(
        agents=[user_proxy, researcher, analyst],
        messages=[],
        max_round=10
    )

    manager = autogen.GroupChatManager(
        groupchat=group_chat,
        llm_config=llm_config
    )

    # Heartbeat periodically
    activity.heartbeat("Running AutoGen group chat")

    await user_proxy.a_initiate_chat(manager, message=task)

    return group_chat.messages[-1]["content"]
```

## Deployment

### Docker Compose

```yaml
version: '3.8'

services:
  temporal:
    image: temporalio/auto-setup:1.24
    ports:
      - "7233:7233"
    environment:
      - DB=postgresql
      - DB_PORT=5432
      - POSTGRES_USER=temporal
      - POSTGRES_PWD=temporal
      - POSTGRES_SEEDS=postgres
    depends_on:
      - postgres

  temporal-ui:
    image: temporalio/ui:2.26
    ports:
      - "8080:8080"
    environment:
      - TEMPORAL_ADDRESS=temporal:7233
    depends_on:
      - temporal

  postgres:
    image: postgres:15
    environment:
      - POSTGRES_USER=temporal
      - POSTGRES_PASSWORD=temporal
    volumes:
      - temporal-data:/var/lib/postgresql/data

  worker:
    build: ./worker
    environment:
      - TEMPORAL_ADDRESS=temporal:7233
    depends_on:
      - temporal

volumes:
  temporal-data:
```

## Summary

| Feature | Description | Use Case |
|---------|-------------|----------|
| Durable Execution | Survives failures | Long-running agents |
| Event Sourcing | Complete history | Debugging, replay |
| Signals/Queries | External interaction | Human-in-loop |
| Child Workflows | Workflow composition | Complex orchestration |
| Timeouts/Retries | Resilience | Unreliable agents |
