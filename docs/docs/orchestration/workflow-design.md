---
sidebar_position: 2
title: Workflow Design
description: Designing effective workflows for Multi-Agent orchestration
---

# Workflow Design

## Workflow Patterns

### Sequential Agent Pipeline

```python
from temporalio import workflow
from datetime import timedelta

@workflow.defn
class SequentialPipelineWorkflow:
    """Agents execute in sequence, passing results forward"""

    @workflow.run
    async def run(self, initial_input: str) -> dict:
        # Stage 1: Research
        research = await workflow.execute_activity(
            research_agent_activity,
            initial_input,
            start_to_close_timeout=timedelta(minutes=10)
        )

        # Stage 2: Analysis (uses research output)
        analysis = await workflow.execute_activity(
            analysis_agent_activity,
            research,
            start_to_close_timeout=timedelta(minutes=15)
        )

        # Stage 3: Synthesis (uses both)
        synthesis = await workflow.execute_activity(
            synthesis_agent_activity,
            {"research": research, "analysis": analysis},
            start_to_close_timeout=timedelta(minutes=10)
        )

        # Stage 4: Review
        final = await workflow.execute_activity(
            review_agent_activity,
            synthesis,
            start_to_close_timeout=timedelta(minutes=5)
        )

        return final
```

### Parallel Fan-Out/Fan-In

```python
import asyncio
from temporalio import workflow

@workflow.defn
class ParallelAgentWorkflow:
    """Multiple agents work in parallel, results aggregated"""

    @workflow.run
    async def run(self, task: str) -> dict:
        # Fan-out: Launch parallel activities
        results = await asyncio.gather(
            workflow.execute_activity(
                web_research_activity,
                task,
                start_to_close_timeout=timedelta(minutes=5)
            ),
            workflow.execute_activity(
                document_research_activity,
                task,
                start_to_close_timeout=timedelta(minutes=5)
            ),
            workflow.execute_activity(
                code_analysis_activity,
                task,
                start_to_close_timeout=timedelta(minutes=5)
            )
        )

        # Fan-in: Aggregate results
        aggregated = await workflow.execute_activity(
            aggregate_results_activity,
            results,
            start_to_close_timeout=timedelta(minutes=3)
        )

        return aggregated
```

### Conditional Branching

```python
@workflow.defn
class ConditionalWorkflow:
    """Route to different agents based on conditions"""

    @workflow.run
    async def run(self, request: dict) -> dict:
        # Classify the request
        classification = await workflow.execute_activity(
            classify_request_activity,
            request,
            start_to_close_timeout=timedelta(minutes=1)
        )

        # Branch based on classification
        if classification["type"] == "technical":
            result = await workflow.execute_activity(
                technical_agent_activity,
                request,
                start_to_close_timeout=timedelta(minutes=10)
            )
        elif classification["type"] == "creative":
            result = await workflow.execute_activity(
                creative_agent_activity,
                request,
                start_to_close_timeout=timedelta(minutes=15)
            )
        else:
            result = await workflow.execute_activity(
                general_agent_activity,
                request,
                start_to_close_timeout=timedelta(minutes=5)
            )

        return result
```

### Iterative Refinement Loop

```python
@workflow.defn
class IterativeRefinementWorkflow:
    """Agent iterates until quality threshold met"""

    def __init__(self):
        self.iteration = 0
        self.max_iterations = 5
        self.quality_threshold = 0.8

    @workflow.run
    async def run(self, task: str) -> dict:
        current_output = None
        quality_score = 0.0

        while self.iteration < self.max_iterations and quality_score < self.quality_threshold:
            self.iteration += 1

            # Generate/refine output
            if current_output is None:
                current_output = await workflow.execute_activity(
                    generate_activity,
                    task,
                    start_to_close_timeout=timedelta(minutes=5)
                )
            else:
                current_output = await workflow.execute_activity(
                    refine_activity,
                    {"output": current_output, "feedback": feedback},
                    start_to_close_timeout=timedelta(minutes=5)
                )

            # Evaluate quality
            evaluation = await workflow.execute_activity(
                evaluate_activity,
                current_output,
                start_to_close_timeout=timedelta(minutes=2)
            )

            quality_score = evaluation["score"]
            feedback = evaluation["feedback"]

        return {
            "output": current_output,
            "iterations": self.iteration,
            "final_score": quality_score
        }

    @workflow.query
    def get_progress(self) -> dict:
        return {
            "iteration": self.iteration,
            "max_iterations": self.max_iterations
        }
```

### Hierarchical Delegation

```python
@workflow.defn
class HierarchicalWorkflow:
    """Manager delegates to specialist child workflows"""

    @workflow.run
    async def run(self, project: dict) -> dict:
        # Manager analyzes and creates subtasks
        subtasks = await workflow.execute_activity(
            analyze_project_activity,
            project,
            start_to_close_timeout=timedelta(minutes=5)
        )

        # Delegate to child workflows
        child_results = []
        for subtask in subtasks:
            # Start child workflow
            handle = await workflow.start_child_workflow(
                SpecialistWorkflow.run,
                subtask,
                id=f"{workflow.info().workflow_id}-{subtask['id']}"
            )
            child_results.append(handle)

        # Wait for all children
        results = await asyncio.gather(*[h.result() for h in child_results])

        # Manager synthesizes results
        final = await workflow.execute_activity(
            synthesize_results_activity,
            results,
            start_to_close_timeout=timedelta(minutes=5)
        )

        return final

@workflow.defn
class SpecialistWorkflow:
    """Specialist handles a specific subtask"""

    @workflow.run
    async def run(self, subtask: dict) -> dict:
        result = await workflow.execute_activity(
            specialist_agent_activity,
            subtask,
            start_to_close_timeout=timedelta(minutes=10)
        )
        return result
```

## State Management

### Workflow State

```python
from dataclasses import dataclass, field
from typing import List, Optional

@dataclass
class WorkflowState:
    status: str = "pending"
    current_step: str = ""
    completed_steps: List[str] = field(default_factory=list)
    errors: List[dict] = field(default_factory=list)
    results: dict = field(default_factory=dict)

@workflow.defn
class StatefulWorkflow:
    def __init__(self):
        self.state = WorkflowState()

    @workflow.run
    async def run(self, input_data: dict) -> dict:
        try:
            self.state.status = "running"

            # Step 1
            self.state.current_step = "research"
            result = await self._execute_step("research", research_activity, input_data)
            self.state.completed_steps.append("research")
            self.state.results["research"] = result

            # Step 2
            self.state.current_step = "analysis"
            result = await self._execute_step("analysis", analysis_activity, result)
            self.state.completed_steps.append("analysis")
            self.state.results["analysis"] = result

            self.state.status = "completed"
            return self.state.results

        except Exception as e:
            self.state.status = "failed"
            self.state.errors.append({
                "step": self.state.current_step,
                "error": str(e)
            })
            raise

    async def _execute_step(self, name: str, activity, input_data):
        return await workflow.execute_activity(
            activity,
            input_data,
            start_to_close_timeout=timedelta(minutes=10)
        )

    @workflow.query
    def get_state(self) -> dict:
        return {
            "status": self.state.status,
            "current_step": self.state.current_step,
            "completed_steps": self.state.completed_steps,
            "errors": self.state.errors
        }
```

### Checkpointing

```python
@workflow.defn
class CheckpointedWorkflow:
    """Workflow with explicit checkpoints for recovery"""

    def __init__(self):
        self.checkpoints = {}

    @workflow.run
    async def run(self, task: str) -> dict:
        # Checkpoint 1: After research
        if "research" not in self.checkpoints:
            research = await workflow.execute_activity(
                research_activity,
                task,
                start_to_close_timeout=timedelta(minutes=10)
            )
            self.checkpoints["research"] = research
        else:
            research = self.checkpoints["research"]

        # Checkpoint 2: After analysis
        if "analysis" not in self.checkpoints:
            analysis = await workflow.execute_activity(
                analysis_activity,
                research,
                start_to_close_timeout=timedelta(minutes=10)
            )
            self.checkpoints["analysis"] = analysis
        else:
            analysis = self.checkpoints["analysis"]

        # Final step
        result = await workflow.execute_activity(
            finalize_activity,
            {"research": research, "analysis": analysis},
            start_to_close_timeout=timedelta(minutes=5)
        )

        return result

    @workflow.query
    def get_checkpoints(self) -> dict:
        return self.checkpoints
```

## Error Handling

### Retry Policies

```python
from temporalio.common import RetryPolicy

# Conservative retry for unreliable operations
conservative_retry = RetryPolicy(
    initial_interval=timedelta(seconds=1),
    backoff_coefficient=2.0,
    maximum_interval=timedelta(minutes=5),
    maximum_attempts=5,
    non_retryable_error_types=["ValidationError", "AuthenticationError"]
)

# Aggressive retry for transient failures
aggressive_retry = RetryPolicy(
    initial_interval=timedelta(milliseconds=100),
    backoff_coefficient=1.5,
    maximum_interval=timedelta(seconds=30),
    maximum_attempts=10
)

@workflow.defn
class ResilientWorkflow:
    @workflow.run
    async def run(self, task: str) -> dict:
        # LLM call with conservative retry
        result = await workflow.execute_activity(
            llm_activity,
            task,
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=conservative_retry
        )

        # API call with aggressive retry
        enriched = await workflow.execute_activity(
            api_enrichment_activity,
            result,
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=aggressive_retry
        )

        return enriched
```

### Compensation (Saga Pattern)

```python
@workflow.defn
class SagaWorkflow:
    """Saga pattern for distributed transactions"""

    def __init__(self):
        self.compensations = []

    @workflow.run
    async def run(self, order: dict) -> dict:
        try:
            # Step 1: Reserve inventory
            inventory = await workflow.execute_activity(
                reserve_inventory_activity,
                order,
                start_to_close_timeout=timedelta(minutes=1)
            )
            self.compensations.append(("release_inventory", inventory))

            # Step 2: Process payment
            payment = await workflow.execute_activity(
                process_payment_activity,
                order,
                start_to_close_timeout=timedelta(minutes=1)
            )
            self.compensations.append(("refund_payment", payment))

            # Step 3: Confirm order
            confirmation = await workflow.execute_activity(
                confirm_order_activity,
                order,
                start_to_close_timeout=timedelta(minutes=1)
            )

            return confirmation

        except Exception as e:
            # Compensate in reverse order
            await self._compensate()
            raise

    async def _compensate(self):
        for action, data in reversed(self.compensations):
            try:
                await workflow.execute_activity(
                    compensate_activity,
                    {"action": action, "data": data},
                    start_to_close_timeout=timedelta(minutes=1)
                )
            except Exception as comp_error:
                workflow.logger.error(f"Compensation failed: {comp_error}")
```

## Best Practices

### Workflow Determinism

```python
@workflow.defn
class DeterministicWorkflow:
    """Workflow following determinism rules"""

    @workflow.run
    async def run(self, input_data: dict) -> dict:
        # WRONG: Non-deterministic
        # current_time = datetime.now()  # Don't use!
        # random_value = random.random()  # Don't use!

        # CORRECT: Use workflow functions
        current_time = workflow.now()

        # CORRECT: Use seeded random via activity
        random_value = await workflow.execute_activity(
            get_random_activity,
            start_to_close_timeout=timedelta(seconds=10)
        )

        # WRONG: Direct I/O
        # data = open("file.txt").read()  # Don't do this!

        # CORRECT: I/O in activity
        data = await workflow.execute_activity(
            read_file_activity,
            "file.txt",
            start_to_close_timeout=timedelta(seconds=30)
        )

        return {"time": current_time.isoformat(), "data": data}
```

### Timeouts Configuration

```python
@workflow.defn
class TimeoutConfiguredWorkflow:
    @workflow.run
    async def run(self, task: str) -> dict:
        # Short operation: tight timeout
        quick_result = await workflow.execute_activity(
            quick_activity,
            task,
            schedule_to_close_timeout=timedelta(seconds=30),
            start_to_close_timeout=timedelta(seconds=10)
        )

        # Long operation: generous timeout with heartbeat
        long_result = await workflow.execute_activity(
            long_running_activity,
            quick_result,
            start_to_close_timeout=timedelta(hours=1),
            heartbeat_timeout=timedelta(minutes=5)
        )

        return {"quick": quick_result, "long": long_result}
```

## Summary

| Pattern | Use Case | Complexity |
|---------|----------|------------|
| Sequential | Linear pipelines | Low |
| Parallel | Independent tasks | Medium |
| Conditional | Dynamic routing | Medium |
| Iterative | Quality refinement | Medium |
| Hierarchical | Complex delegation | High |
| Saga | Distributed transactions | High |
