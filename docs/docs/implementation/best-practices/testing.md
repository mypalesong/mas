---
sidebar_position: 3
title: Testing
description: Testing strategies for multi-agent systems
---

# Testing

## Unit Testing Agents

```python
import pytest
from unittest.mock import AsyncMock

class TestResearchAgent:
    @pytest.fixture
    def agent(self):
        agent = ResearchAgent("test-agent")
        agent.llm = AsyncMock()
        return agent

    @pytest.mark.asyncio
    async def test_search_returns_findings(self, agent):
        agent.llm.ainvoke.return_value = AsyncMock(
            content="Finding 1\nFinding 2"
        )

        result = await agent.search("test query")

        assert len(result) > 0
        agent.llm.ainvoke.assert_called_once()

    @pytest.mark.asyncio
    async def test_handles_empty_response(self, agent):
        agent.llm.ainvoke.return_value = AsyncMock(content="")

        result = await agent.search("test query")

        assert result == []
```

## Integration Testing

```python
@pytest.mark.integration
class TestAgentWorkflow:
    @pytest.fixture
    async def workflow(self):
        return ResearchWorkflow()

    @pytest.mark.asyncio
    async def test_full_workflow(self, workflow):
        result = await workflow.run({
            "query": "test topic",
            "max_steps": 3
        })

        assert "report" in result
        assert result["status"] == "completed"
```

## Mocking LLM Responses

```python
@pytest.fixture
def mock_llm():
    responses = [
        "Research findings here",
        "Analysis complete",
        "Final report"
    ]
    mock = AsyncMock()
    mock.ainvoke.side_effect = [
        AsyncMock(content=r) for r in responses
    ]
    return mock
```

## Testing Temporal Workflows

```python
from temporalio.testing import WorkflowEnvironment

@pytest.mark.asyncio
async def test_temporal_workflow():
    async with await WorkflowEnvironment.start_time_skipping() as env:
        async with Worker(
            env.client,
            task_queue="test",
            workflows=[MyWorkflow],
            activities=[my_activity]
        ):
            result = await env.client.execute_workflow(
                MyWorkflow.run,
                {"input": "test"},
                id="test-workflow",
                task_queue="test"
            )
            assert result["status"] == "success"
```

## Summary

| Test Type | Purpose | Tools |
|-----------|---------|-------|
| Unit | Agent logic | pytest, mock |
| Integration | Workflow | pytest, fixtures |
| E2E | Full system | Docker, pytest |
