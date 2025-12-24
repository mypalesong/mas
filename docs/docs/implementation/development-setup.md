---
sidebar_position: 3
title: Development Setup
description: Setting up your local development environment
---

# Development Setup

## Prerequisites

```bash
# Check versions
python --version  # 3.11+
docker --version  # 24+
node --version    # 18+ (optional)
```

## Environment Setup

### 1. Clone and Initialize

```bash
git clone <your-repo>
cd mas-project

# Create virtual environment
python -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
pip install -r requirements-dev.txt
```

### 2. Environment Variables

```bash
cp .env.example .env

# Edit .env with your API keys
# Required:
# - OPENAI_API_KEY
# - ANTHROPIC_API_KEY (optional)
```

### 3. Start Infrastructure

```bash
cd docker
docker-compose up -d

# Verify all services are running
docker-compose ps

# Expected output:
# NAME              STATUS    PORTS
# temporal          running   7233/tcp
# temporal-ui       running   0.0.0.0:8080->8080/tcp
# neo4j             running   7474/tcp, 7687/tcp
# redis             running   6379/tcp
# otel-collector    running   4317/tcp, 4318/tcp
# grafana           running   0.0.0.0:3000->3000/tcp
```

## Verify Setup

### Test LLM Connection

```python
# scripts/test_llm.py
import asyncio
from langchain_openai import ChatOpenAI

async def test():
    llm = ChatOpenAI(model="gpt-4")
    response = await llm.ainvoke("Say 'Hello MAS!'")
    print(response.content)

asyncio.run(test())
```

### Test Temporal

```python
# scripts/test_temporal.py
import asyncio
from temporalio.client import Client

async def test():
    client = await Client.connect("localhost:7233")
    print(f"Connected to Temporal: {client.identity}")

asyncio.run(test())
```

### Test Neo4j

```python
# scripts/test_neo4j.py
import asyncio
from neo4j import AsyncGraphDatabase

async def test():
    driver = AsyncGraphDatabase.driver(
        "bolt://localhost:7687",
        auth=("neo4j", "password")
    )
    async with driver.session() as session:
        result = await session.run("RETURN 1 as n")
        record = await result.single()
        print(f"Neo4j connected: {record['n']}")
    await driver.close()

asyncio.run(test())
```

## IDE Configuration

### VS Code

```json
// .vscode/settings.json
{
  "python.defaultInterpreterPath": "${workspaceFolder}/venv/bin/python",
  "python.formatting.provider": "black",
  "python.linting.enabled": true,
  "python.linting.ruffEnabled": true,
  "editor.formatOnSave": true
}
```

### PyCharm

- Set interpreter to `venv/bin/python`
- Enable Black formatter
- Configure Ruff linter

## Development Commands

```bash
# Run API server with hot reload
uvicorn src.api.main:app --reload --port 8000

# Run Temporal worker
python -m src.orchestration.worker

# Run tests
pytest tests/ -v

# Run specific test
pytest tests/unit/test_agents.py -v

# Format code
black src/ tests/
ruff check src/ tests/ --fix

# Type checking
mypy src/
```

## Debugging

### LangGraph Debugging

```python
from langgraph.graph import StateGraph

# Enable debug mode
graph = StateGraph(State)
# ... build graph ...

app = graph.compile()

# Print graph structure
print(app.get_graph().draw_mermaid())

# Step through execution
async for event in app.astream(input, stream_mode="debug"):
    print(event)
```

### Temporal Debugging

```bash
# View Temporal UI
open http://localhost:8080

# List workflows
temporal workflow list

# Describe workflow
temporal workflow describe --workflow-id <id>
```

### Observability

```bash
# View traces in Grafana
open http://localhost:3000

# Navigate to Explore > Tempo
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| LLM timeout | Check API key, increase timeout |
| Temporal connection | Verify `docker-compose up` |
| Neo4j auth failed | Reset password in docker-compose |
| Port conflicts | Change ports in docker-compose |
