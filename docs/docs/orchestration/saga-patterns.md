---
sidebar_position: 4
title: Saga Patterns
description: Implementing saga patterns for distributed transactions in MAS
---

# Saga Patterns

## Overview

Sagas are a pattern for managing distributed transactions across multiple services or agents. When a step fails, compensating actions undo the effects of previous steps.

## Basic Saga Pattern

```python
from temporalio import workflow, activity
from dataclasses import dataclass, field
from typing import List, Callable, Any

@dataclass
class SagaStep:
    name: str
    action: str  # Activity name
    compensation: str  # Compensation activity name
    input: Any

@dataclass
class SagaState:
    completed_steps: List[str] = field(default_factory=list)
    compensated_steps: List[str] = field(default_factory=list)
    current_step: str = ""
    status: str = "pending"

@workflow.defn
class SagaWorkflow:
    """Generic saga workflow pattern"""

    def __init__(self):
        self.state = SagaState()
        self.compensations: List[tuple] = []

    @workflow.run
    async def run(self, steps: List[dict]) -> dict:
        self.state.status = "running"

        try:
            for step_dict in steps:
                step = SagaStep(**step_dict)
                self.state.current_step = step.name

                # Execute step
                result = await workflow.execute_activity(
                    step.action,
                    step.input,
                    start_to_close_timeout=timedelta(minutes=5)
                )

                # Record compensation
                self.compensations.append((step.compensation, result))
                self.state.completed_steps.append(step.name)

            self.state.status = "completed"
            return {"status": "success", "state": self.state}

        except Exception as e:
            self.state.status = "compensating"
            await self._compensate()
            self.state.status = "compensated"

            return {
                "status": "compensated",
                "error": str(e),
                "state": self.state
            }

    async def _compensate(self):
        """Execute compensations in reverse order"""
        for compensation_activity, data in reversed(self.compensations):
            try:
                self.state.current_step = f"compensating_{compensation_activity}"

                await workflow.execute_activity(
                    compensation_activity,
                    data,
                    start_to_close_timeout=timedelta(minutes=5)
                )

                self.state.compensated_steps.append(compensation_activity)

            except Exception as e:
                workflow.logger.error(
                    f"Compensation {compensation_activity} failed: {e}"
                )
                # Continue with other compensations

    @workflow.query
    def get_state(self) -> dict:
        return {
            "status": self.state.status,
            "current_step": self.state.current_step,
            "completed": self.state.completed_steps,
            "compensated": self.state.compensated_steps
        }
```

## Agent Saga Example

```python
@workflow.defn
class AgentSagaWorkflow:
    """Saga for multi-agent task execution"""

    def __init__(self):
        self.artifacts = {}
        self.compensations = []

    @workflow.run
    async def run(self, task: dict) -> dict:
        try:
            # Step 1: Research Agent creates report
            research = await workflow.execute_activity(
                create_research_report,
                task,
                start_to_close_timeout=timedelta(minutes=10)
            )
            self.artifacts["research"] = research
            self.compensations.append(("delete_research_report", research["id"]))

            # Step 2: Analysis Agent processes research
            analysis = await workflow.execute_activity(
                create_analysis,
                {"research_id": research["id"]},
                start_to_close_timeout=timedelta(minutes=15)
            )
            self.artifacts["analysis"] = analysis
            self.compensations.append(("delete_analysis", analysis["id"]))

            # Step 3: Publication Agent publishes results
            publication = await workflow.execute_activity(
                publish_results,
                {
                    "research_id": research["id"],
                    "analysis_id": analysis["id"]
                },
                start_to_close_timeout=timedelta(minutes=5)
            )
            self.artifacts["publication"] = publication
            self.compensations.append(("unpublish_results", publication["id"]))

            return {
                "status": "success",
                "artifacts": self.artifacts
            }

        except Exception as e:
            workflow.logger.error(f"Saga failed: {e}")
            await self._rollback()
            raise

    async def _rollback(self):
        """Rollback all completed steps"""
        for action, artifact_id in reversed(self.compensations):
            try:
                await workflow.execute_activity(
                    action,
                    artifact_id,
                    start_to_close_timeout=timedelta(minutes=5)
                )
                workflow.logger.info(f"Compensated: {action}")
            except Exception as e:
                workflow.logger.error(f"Compensation failed: {action} - {e}")

# Compensation activities
@activity.defn
async def delete_research_report(report_id: str) -> bool:
    """Delete research report"""
    await research_service.delete(report_id)
    return True

@activity.defn
async def delete_analysis(analysis_id: str) -> bool:
    """Delete analysis"""
    await analysis_service.delete(analysis_id)
    return True

@activity.defn
async def unpublish_results(publication_id: str) -> bool:
    """Unpublish results"""
    await publication_service.unpublish(publication_id)
    return True
```

## Choreography-Based Saga

```python
from temporalio import workflow
from enum import Enum

class SagaEvent(str, Enum):
    RESEARCH_STARTED = "research_started"
    RESEARCH_COMPLETED = "research_completed"
    RESEARCH_FAILED = "research_failed"
    ANALYSIS_STARTED = "analysis_started"
    ANALYSIS_COMPLETED = "analysis_completed"
    ANALYSIS_FAILED = "analysis_failed"
    PUBLICATION_STARTED = "publication_started"
    PUBLICATION_COMPLETED = "publication_completed"
    PUBLICATION_FAILED = "publication_failed"

@workflow.defn
class ChoreographedSagaWorkflow:
    """Event-driven saga using signals"""

    def __init__(self):
        self.events: List[SagaEvent] = []
        self.data = {}
        self.status = "pending"

    @workflow.run
    async def run(self, task: dict) -> dict:
        # Start research
        await workflow.execute_activity(
            start_research_agent,
            task,
            start_to_close_timeout=timedelta(minutes=1)
        )

        # Wait for events
        while self.status not in ["completed", "failed", "compensated"]:
            await workflow.wait_condition(
                lambda: len(self.events) > 0 and
                self.events[-1] in [
                    SagaEvent.PUBLICATION_COMPLETED,
                    SagaEvent.PUBLICATION_FAILED,
                    SagaEvent.RESEARCH_FAILED,
                    SagaEvent.ANALYSIS_FAILED
                ]
            )

            last_event = self.events[-1]

            if last_event == SagaEvent.RESEARCH_COMPLETED:
                # Trigger analysis
                await workflow.execute_activity(
                    start_analysis_agent,
                    self.data.get("research"),
                    start_to_close_timeout=timedelta(minutes=1)
                )

            elif last_event == SagaEvent.ANALYSIS_COMPLETED:
                # Trigger publication
                await workflow.execute_activity(
                    start_publication_agent,
                    self.data.get("analysis"),
                    start_to_close_timeout=timedelta(minutes=1)
                )

            elif last_event == SagaEvent.PUBLICATION_COMPLETED:
                self.status = "completed"

            elif last_event in [
                SagaEvent.RESEARCH_FAILED,
                SagaEvent.ANALYSIS_FAILED,
                SagaEvent.PUBLICATION_FAILED
            ]:
                await self._compensate(last_event)
                self.status = "compensated"

        return {"status": self.status, "data": self.data}

    @workflow.signal
    async def saga_event(self, event: str, data: dict = None):
        """Receive saga events"""
        self.events.append(SagaEvent(event))
        if data:
            self.data.update(data)

    async def _compensate(self, failed_event: SagaEvent):
        """Compensate based on failure point"""
        if failed_event == SagaEvent.PUBLICATION_FAILED:
            # Compensate publication and analysis
            await workflow.execute_activity(
                compensate_analysis,
                self.data.get("analysis"),
                start_to_close_timeout=timedelta(minutes=5)
            )

        if failed_event in [SagaEvent.PUBLICATION_FAILED, SagaEvent.ANALYSIS_FAILED]:
            # Compensate research
            await workflow.execute_activity(
                compensate_research,
                self.data.get("research"),
                start_to_close_timeout=timedelta(minutes=5)
            )
```

## Parallel Saga

```python
@workflow.defn
class ParallelSagaWorkflow:
    """Saga with parallel execution and coordinated compensation"""

    @workflow.run
    async def run(self, task: dict) -> dict:
        # Parallel execution
        try:
            results = await asyncio.gather(
                self._execute_with_compensation(
                    "agent_a_activity",
                    "compensate_agent_a",
                    task
                ),
                self._execute_with_compensation(
                    "agent_b_activity",
                    "compensate_agent_b",
                    task
                ),
                self._execute_with_compensation(
                    "agent_c_activity",
                    "compensate_agent_c",
                    task
                ),
                return_exceptions=True
            )

            # Check for failures
            failures = [r for r in results if isinstance(r, Exception)]
            if failures:
                # Compensate successful ones
                await self._compensate_successful(results)
                raise Exception(f"Parallel saga failed: {failures}")

            return {"status": "success", "results": results}

        except Exception as e:
            raise

    async def _execute_with_compensation(
        self,
        activity_name: str,
        compensation_name: str,
        input_data: dict
    ) -> dict:
        """Execute activity and track compensation"""
        result = await workflow.execute_activity(
            activity_name,
            input_data,
            start_to_close_timeout=timedelta(minutes=10)
        )
        return {
            "activity": activity_name,
            "compensation": compensation_name,
            "result": result
        }

    async def _compensate_successful(self, results: list):
        """Compensate only successful results"""
        compensations = []

        for result in results:
            if not isinstance(result, Exception):
                compensations.append(
                    workflow.execute_activity(
                        result["compensation"],
                        result["result"],
                        start_to_close_timeout=timedelta(minutes=5)
                    )
                )

        await asyncio.gather(*compensations, return_exceptions=True)
```

## Saga with Timeouts

```python
@workflow.defn
class TimedSagaWorkflow:
    """Saga with step-level timeouts"""

    @workflow.run
    async def run(self, task: dict) -> dict:
        compensations = []

        steps = [
            ("reserve_resources", "release_resources", timedelta(minutes=5)),
            ("execute_agent_task", "rollback_agent_task", timedelta(minutes=30)),
            ("commit_results", "delete_results", timedelta(minutes=5))
        ]

        try:
            for action, compensation, timeout in steps:
                try:
                    result = await asyncio.wait_for(
                        workflow.execute_activity(
                            action,
                            task,
                            start_to_close_timeout=timeout
                        ),
                        timeout=timeout.total_seconds()
                    )
                    compensations.append((compensation, result))

                except asyncio.TimeoutError:
                    workflow.logger.error(f"Step {action} timed out")
                    raise SagaTimeoutError(f"Step {action} exceeded {timeout}")

            return {"status": "success"}

        except Exception as e:
            # Compensate with extended timeouts
            for comp_action, comp_data in reversed(compensations):
                try:
                    await workflow.execute_activity(
                        comp_action,
                        comp_data,
                        start_to_close_timeout=timedelta(minutes=10)
                    )
                except Exception as comp_e:
                    workflow.logger.error(f"Compensation failed: {comp_e}")

            raise
```

## Saga State Machine

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Saga State Machine                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│    ┌──────────┐                                                             │
│    │  START   │                                                             │
│    └────┬─────┘                                                             │
│         │                                                                    │
│         ▼                                                                    │
│    ┌──────────┐  success   ┌──────────┐  success   ┌──────────┐            │
│    │  Step 1  │ ─────────► │  Step 2  │ ─────────► │  Step 3  │            │
│    └────┬─────┘            └────┬─────┘            └────┬─────┘            │
│         │                       │                       │                   │
│         │ failure               │ failure               │ failure          │
│         │                       │                       │                   │
│         ▼                       ▼                       ▼                   │
│    ┌──────────┐            ┌──────────┐            ┌──────────┐            │
│    │  Comp 1  │ ◄───────── │  Comp 2  │ ◄───────── │  Comp 3  │            │
│    └────┬─────┘            └────┬─────┘            └──────────┘            │
│         │                       │                                           │
│         │                       │                  success                  │
│         ▼                       ▼                       │                   │
│    ┌──────────┐            ┌──────────┐                 ▼                   │
│    │  FAILED  │            │  FAILED  │            ┌──────────┐            │
│    └──────────┘            └──────────┘            │ COMPLETE │            │
│                                                     └──────────┘            │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Best Practices

### Idempotent Operations

```python
@activity.defn
async def idempotent_create_activity(data: dict) -> dict:
    """Idempotent activity - safe to retry"""
    idempotency_key = data["idempotency_key"]

    # Check if already processed
    existing = await db.get_by_idempotency_key(idempotency_key)
    if existing:
        return existing

    # Create new
    result = await db.create(data)
    return result
```

### Compensation Logging

```python
@activity.defn
async def logged_compensation_activity(artifact_id: str) -> bool:
    """Compensation with audit logging"""
    try:
        # Log compensation start
        await audit_log.record({
            "action": "compensation_started",
            "artifact_id": artifact_id,
            "timestamp": datetime.utcnow()
        })

        # Perform compensation
        await service.delete(artifact_id)

        # Log success
        await audit_log.record({
            "action": "compensation_completed",
            "artifact_id": artifact_id,
            "timestamp": datetime.utcnow()
        })

        return True

    except Exception as e:
        # Log failure
        await audit_log.record({
            "action": "compensation_failed",
            "artifact_id": artifact_id,
            "error": str(e),
            "timestamp": datetime.utcnow()
        })
        raise
```

## Summary

| Pattern | Use Case | Compensation |
|---------|----------|--------------|
| Orchestrated | Central control | Sequential |
| Choreographed | Event-driven | Triggered |
| Parallel | Independent steps | Coordinated |
| Timed | SLA requirements | Extended timeout |
