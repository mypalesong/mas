---
sidebar_position: 1
title: Quickstart
description: Get started with Multi-Agent System development
---

# Quickstart

## Prerequisites

- Python 3.11+
- Docker and Docker Compose
- Node.js 18+ (for some tooling)

## Project Setup

### 1. Create Project Structure

```bash
mkdir mas-project && cd mas-project

# Create directory structure
mkdir -p \
  src/agents \
  src/orchestration \
  src/tools \
  src/observability \
  config \
  tests \
  docker

# Initialize Python project
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows
```

### 2. Install Dependencies

```bash
# requirements.txt
cat > requirements.txt << 'EOF'
# Agent Frameworks
langgraph>=0.2.0
langchain>=0.3.0
langchain-openai>=0.2.0
autogen-agentchat>=0.4.0

# Orchestration
temporalio>=1.7.0

# Data Stores
neo4j>=5.0.0
redis>=5.0.0

# Observability
opentelemetry-api>=1.27.0
opentelemetry-sdk>=1.27.0
opentelemetry-exporter-otlp>=1.27.0
structlog>=24.0.0

# Utilities
pydantic>=2.0.0
httpx>=0.27.0
python-dotenv>=1.0.0
EOF

pip install -r requirements.txt
```

### 3. Environment Configuration

```bash
# .env
cat > .env << 'EOF'
# LLM Configuration
OPENAI_API_KEY=your-api-key
ANTHROPIC_API_KEY=your-api-key

# Infrastructure
TEMPORAL_ADDRESS=localhost:7233
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=password
REDIS_URL=redis://localhost:6379

# Observability
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317
OTEL_SERVICE_NAME=mas-agents
EOF
```

## Quick Start with LangGraph

### Simple Multi-Agent Workflow

```python
# src/agents/simple_workflow.py
from typing import TypedDict, Annotated
import operator
from langgraph.graph import StateGraph, START, END
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, AIMessage

# State definition
class AgentState(TypedDict):
    messages: Annotated[list, operator.add]
    current_agent: str
    task_complete: bool

# Initialize LLM
llm = ChatOpenAI(model="gpt-4")

# Agent nodes
async def researcher_node(state: AgentState) -> dict:
    """Research agent gathers information"""
    messages = state["messages"]
    response = await llm.ainvoke([
        {"role": "system", "content": "You are a research assistant. Gather relevant information."},
        *messages
    ])
    return {
        "messages": [AIMessage(content=response.content, name="researcher")],
        "current_agent": "researcher"
    }

async def analyst_node(state: AgentState) -> dict:
    """Analysis agent processes information"""
    messages = state["messages"]
    response = await llm.ainvoke([
        {"role": "system", "content": "You are an analyst. Analyze the research findings."},
        *messages
    ])
    return {
        "messages": [AIMessage(content=response.content, name="analyst")],
        "current_agent": "analyst",
        "task_complete": True
    }

# Build graph
def create_workflow():
    graph = StateGraph(AgentState)

    # Add nodes
    graph.add_node("researcher", researcher_node)
    graph.add_node("analyst", analyst_node)

    # Add edges
    graph.add_edge(START, "researcher")
    graph.add_edge("researcher", "analyst")
    graph.add_edge("analyst", END)

    return graph.compile()

# Run workflow
async def main():
    workflow = create_workflow()

    result = await workflow.ainvoke({
        "messages": [HumanMessage(content="Research AI agent frameworks and analyze their strengths")],
        "current_agent": "",
        "task_complete": False
    })

    print("Final Result:")
    for msg in result["messages"]:
        print(f"{msg.name}: {msg.content[:200]}...")

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
```

## Quick Start with AutoGen

### Multi-Agent Conversation

```python
# src/agents/autogen_example.py
import autogen
from dotenv import load_dotenv

load_dotenv()

# LLM Configuration
llm_config = {
    "model": "gpt-4",
    "temperature": 0.7
}

def create_agents():
    # Research Agent
    researcher = autogen.AssistantAgent(
        name="Researcher",
        system_message="""You are a research specialist.
        Gather information and cite your sources.""",
        llm_config=llm_config
    )

    # Analyst Agent
    analyst = autogen.AssistantAgent(
        name="Analyst",
        system_message="""You are a data analyst.
        Analyze findings and identify patterns.""",
        llm_config=llm_config
    )

    # User Proxy (orchestrator)
    user_proxy = autogen.UserProxyAgent(
        name="Admin",
        human_input_mode="NEVER",
        max_consecutive_auto_reply=10,
        is_termination_msg=lambda x: "TASK COMPLETE" in x.get("content", ""),
        code_execution_config=False
    )

    return researcher, analyst, user_proxy

async def run_group_chat():
    researcher, analyst, user_proxy = create_agents()

    # Create group chat
    group_chat = autogen.GroupChat(
        agents=[user_proxy, researcher, analyst],
        messages=[],
        max_round=10
    )

    manager = autogen.GroupChatManager(
        groupchat=group_chat,
        llm_config=llm_config
    )

    # Start conversation
    await user_proxy.a_initiate_chat(
        manager,
        message="Research the benefits of multi-agent systems and provide analysis. Say 'TASK COMPLETE' when done."
    )

    return group_chat.messages

if __name__ == "__main__":
    import asyncio
    messages = asyncio.run(run_group_chat())
    for msg in messages:
        print(f"{msg['name']}: {msg['content'][:100]}...")
```

## Infrastructure Setup

### Docker Compose

```yaml
# docker/docker-compose.yml
version: '3.8'

services:
  # Temporal for orchestration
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

  # Database for Temporal
  postgres:
    image: postgres:15
    environment:
      - POSTGRES_USER=temporal
      - POSTGRES_PASSWORD=temporal
    volumes:
      - postgres-data:/var/lib/postgresql/data

  # Neo4j for knowledge graph
  neo4j:
    image: neo4j:5.15
    ports:
      - "7474:7474"
      - "7687:7687"
    environment:
      - NEO4J_AUTH=neo4j/password
    volumes:
      - neo4j-data:/data

  # Redis for caching
  redis:
    image: redis:7
    ports:
      - "6379:6379"

  # Observability
  otel-collector:
    image: otel/opentelemetry-collector-contrib:0.91.0
    command: ["--config=/etc/otel-collector-config.yaml"]
    volumes:
      - ../config/otel-collector-config.yaml:/etc/otel-collector-config.yaml
    ports:
      - "4317:4317"
      - "4318:4318"

  grafana:
    image: grafana/grafana:10.2.3
    ports:
      - "3000:3000"
    environment:
      - GF_AUTH_ANONYMOUS_ENABLED=true
      - GF_AUTH_ANONYMOUS_ORG_ROLE=Admin

volumes:
  postgres-data:
  neo4j-data:
```

### Start Infrastructure

```bash
cd docker
docker-compose up -d

# Verify services
docker-compose ps
```

## Adding Observability

```python
# src/observability/setup.py
from opentelemetry import trace, metrics
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.resources import Resource
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.trace.export import BatchSpanProcessor

def setup_observability(service_name: str = "mas-agents"):
    resource = Resource.create({"service.name": service_name})

    # Traces
    trace_provider = TracerProvider(resource=resource)
    trace_provider.add_span_processor(
        BatchSpanProcessor(OTLPSpanExporter())
    )
    trace.set_tracer_provider(trace_provider)

    return trace.get_tracer(service_name)

# Usage in your agent code
tracer = setup_observability()

async def agent_task(task: dict):
    with tracer.start_as_current_span("agent.process_task") as span:
        span.set_attribute("task.id", task["id"])
        result = await process(task)
        return result
```

## Next Steps

1. **[Project Structure](./project-structure)** - Organize your codebase
2. **[Development Setup](./development-setup)** - Local development environment
3. **[Reference Architectures](./reference/multi-agent-orchestration)** - Production patterns
