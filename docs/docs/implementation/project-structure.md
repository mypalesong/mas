---
sidebar_position: 2
title: Project Structure
description: Recommended project organization for MAS applications
---

# Project Structure

## Recommended Layout

```
mas-project/
├── src/
│   ├── __init__.py
│   ├── agents/                     # Agent implementations
│   │   ├── __init__.py
│   │   ├── base.py                 # Base agent class
│   │   ├── research_agent.py
│   │   ├── analysis_agent.py
│   │   └── coordinator_agent.py
│   │
│   ├── workflows/                  # LangGraph workflows
│   │   ├── __init__.py
│   │   ├── research_workflow.py
│   │   └── analysis_workflow.py
│   │
│   ├── orchestration/              # Temporal workflows
│   │   ├── __init__.py
│   │   ├── workflows.py
│   │   ├── activities.py
│   │   └── worker.py
│   │
│   ├── tools/                      # Agent tools
│   │   ├── __init__.py
│   │   ├── web_search.py
│   │   ├── file_operations.py
│   │   └── code_execution.py
│   │
│   ├── storage/                    # Data access
│   │   ├── __init__.py
│   │   ├── neo4j_client.py
│   │   ├── redis_client.py
│   │   └── models.py
│   │
│   ├── policy/                     # OPA integration
│   │   ├── __init__.py
│   │   ├── client.py
│   │   └── policies/
│   │       ├── authz.rego
│   │       └── tools.rego
│   │
│   ├── observability/              # Telemetry
│   │   ├── __init__.py
│   │   ├── tracing.py
│   │   ├── metrics.py
│   │   └── logging.py
│   │
│   └── api/                        # External API
│       ├── __init__.py
│       ├── main.py
│       └── routes/
│           ├── tasks.py
│           └── agents.py
│
├── config/                         # Configuration files
│   ├── settings.py
│   ├── otel-collector-config.yaml
│   └── grafana/
│       └── dashboards/
│
├── tests/                          # Test suite
│   ├── __init__.py
│   ├── conftest.py
│   ├── unit/
│   │   ├── test_agents.py
│   │   └── test_tools.py
│   ├── integration/
│   │   └── test_workflows.py
│   └── e2e/
│       └── test_scenarios.py
│
├── docker/                         # Docker configuration
│   ├── Dockerfile
│   ├── Dockerfile.worker
│   └── docker-compose.yml
│
├── scripts/                        # Utility scripts
│   ├── setup.sh
│   └── deploy.sh
│
├── docs/                           # Documentation
│   └── api.md
│
├── .env.example
├── .gitignore
├── pyproject.toml
├── requirements.txt
└── README.md
```

## Key Components

### Base Agent Class

```python
# src/agents/base.py
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional
from opentelemetry import trace
from pydantic import BaseModel

tracer = trace.get_tracer("mas.agent")

class AgentConfig(BaseModel):
    model: str = "gpt-4"
    temperature: float = 0.7
    max_tokens: int = 4000

class BaseAgent(ABC):
    def __init__(self, agent_id: str, config: AgentConfig = None):
        self.agent_id = agent_id
        self.config = config or AgentConfig()

    @abstractmethod
    async def process(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """Process input and return result"""
        pass

    async def execute(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """Execute with observability"""
        with tracer.start_as_current_span(
            f"agent.{self.__class__.__name__}.execute",
            attributes={"agent.id": self.agent_id}
        ):
            return await self.process(input_data)
```

### Configuration

```python
# config/settings.py
from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    # LLM
    openai_api_key: str
    anthropic_api_key: str = ""

    # Infrastructure
    temporal_address: str = "localhost:7233"
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    neo4j_password: str = "password"
    redis_url: str = "redis://localhost:6379"

    # Observability
    otel_exporter_endpoint: str = "http://localhost:4317"
    service_name: str = "mas-agents"

    class Config:
        env_file = ".env"

@lru_cache()
def get_settings() -> Settings:
    return Settings()
```

### API Entry Point

```python
# src/api/main.py
from fastapi import FastAPI
from contextlib import asynccontextmanager
from src.observability.tracing import setup_observability
from src.storage.neo4j_client import Neo4jClient
from config.settings import get_settings

settings = get_settings()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    setup_observability(settings.service_name)
    app.state.neo4j = Neo4jClient(settings.neo4j_uri)
    yield
    # Shutdown
    await app.state.neo4j.close()

app = FastAPI(title="MAS API", lifespan=lifespan)

@app.get("/health")
async def health():
    return {"status": "healthy"}
```

## Development Workflow

```bash
# Install in development mode
pip install -e ".[dev]"

# Run tests
pytest tests/ -v

# Start API server
uvicorn src.api.main:app --reload

# Start Temporal worker
python -m src.orchestration.worker

# Format code
black src/ tests/
ruff check src/ tests/
```

## Summary

| Directory | Purpose |
|-----------|---------|
| `src/agents/` | Agent implementations |
| `src/workflows/` | LangGraph workflows |
| `src/orchestration/` | Temporal workflows |
| `src/tools/` | Agent tools |
| `src/storage/` | Data access layer |
| `src/policy/` | OPA policies |
| `src/observability/` | Telemetry |
| `src/api/` | REST API |
