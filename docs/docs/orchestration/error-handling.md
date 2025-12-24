---
sidebar_position: 5
title: Error Handling
description: Comprehensive error handling strategies in Temporal workflows
---

# Error Handling

## Error Categories

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         Error Categories                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Transient Errors               Permanent Errors           Business Errors  │
│  ─────────────────              ────────────────           ───────────────  │
│  • Network timeout              • Invalid input            • Quota exceeded │
│  • Service unavailable          • Authentication fail      • Policy violation│
│  • Rate limiting                • Resource not found       • Validation fail│
│  • Temporary overload           • Schema mismatch          • Business rule  │
│                                                                              │
│       ↓                              ↓                          ↓           │
│    Retry                         Fail Fast                   Handle         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Workflow-Level Error Handling

### Try-Catch Pattern

```python
from temporalio import workflow
from temporalio.exceptions import (
    ActivityError,
    ApplicationError,
    ChildWorkflowError,
    CancelledError
)

@workflow.defn
class ErrorHandlingWorkflow:
    @workflow.run
    async def run(self, input: dict) -> dict:
        try:
            result = await self._execute_workflow(input)
            return {"status": "success", "result": result}

        except CancelledError:
            # Workflow was cancelled
            workflow.logger.info("Workflow cancelled, cleaning up")
            await self._cleanup()
            raise

        except ActivityError as e:
            # Activity failed after all retries
            workflow.logger.error(f"Activity failed: {e.cause}")
            return await self._handle_activity_failure(e)

        except ChildWorkflowError as e:
            # Child workflow failed
            workflow.logger.error(f"Child workflow failed: {e.cause}")
            return await self._handle_child_failure(e)

        except ApplicationError as e:
            # Application-specific error
            workflow.logger.error(f"Application error: {e.message}")
            if e.non_retryable:
                return {"status": "failed", "error": e.message}
            raise  # Retry

        except Exception as e:
            # Unexpected error
            workflow.logger.error(f"Unexpected error: {e}")
            raise ApplicationError(
                f"Unexpected error: {e}",
                non_retryable=True
            )

    async def _handle_activity_failure(self, error: ActivityError) -> dict:
        """Handle activity failures with fallback"""
        cause = error.cause

        if "rate limit" in str(cause).lower():
            # Wait and retry via continue-as-new
            await workflow.sleep(timedelta(minutes=5))
            return await workflow.continue_as_new(self.current_input)

        if "timeout" in str(cause).lower():
            # Try with longer timeout
            return await self._retry_with_extended_timeout()

        return {"status": "failed", "error": str(cause)}
```

### Error Classification

```python
from enum import Enum
from dataclasses import dataclass

class ErrorCategory(str, Enum):
    TRANSIENT = "transient"
    PERMANENT = "permanent"
    BUSINESS = "business"
    UNKNOWN = "unknown"

@dataclass
class ClassifiedError:
    category: ErrorCategory
    message: str
    retryable: bool
    original_error: Exception

class ErrorClassifier:
    TRANSIENT_PATTERNS = [
        "timeout",
        "connection refused",
        "service unavailable",
        "rate limit",
        "too many requests",
        "temporary",
        "retry"
    ]

    PERMANENT_PATTERNS = [
        "not found",
        "unauthorized",
        "forbidden",
        "invalid",
        "malformed"
    ]

    @classmethod
    def classify(cls, error: Exception) -> ClassifiedError:
        error_str = str(error).lower()

        for pattern in cls.TRANSIENT_PATTERNS:
            if pattern in error_str:
                return ClassifiedError(
                    category=ErrorCategory.TRANSIENT,
                    message=str(error),
                    retryable=True,
                    original_error=error
                )

        for pattern in cls.PERMANENT_PATTERNS:
            if pattern in error_str:
                return ClassifiedError(
                    category=ErrorCategory.PERMANENT,
                    message=str(error),
                    retryable=False,
                    original_error=error
                )

        return ClassifiedError(
            category=ErrorCategory.UNKNOWN,
            message=str(error),
            retryable=True,  # Default to retry for unknown
            original_error=error
        )
```

## Activity-Level Error Handling

### Retry Configuration

```python
from temporalio.common import RetryPolicy
from datetime import timedelta

# Different retry policies for different scenarios
RETRY_POLICIES = {
    "llm_call": RetryPolicy(
        initial_interval=timedelta(seconds=1),
        backoff_coefficient=2.0,
        maximum_interval=timedelta(minutes=1),
        maximum_attempts=5,
        non_retryable_error_types=[
            "AuthenticationError",
            "InvalidPromptError",
            "ContentFilterError"
        ]
    ),

    "external_api": RetryPolicy(
        initial_interval=timedelta(milliseconds=500),
        backoff_coefficient=1.5,
        maximum_interval=timedelta(seconds=30),
        maximum_attempts=10,
        non_retryable_error_types=[
            "NotFoundError",
            "UnauthorizedError"
        ]
    ),

    "database": RetryPolicy(
        initial_interval=timedelta(milliseconds=100),
        backoff_coefficient=2.0,
        maximum_interval=timedelta(seconds=10),
        maximum_attempts=5
    ),

    "no_retry": RetryPolicy(
        maximum_attempts=1
    )
}

@workflow.defn
class PolicyBasedWorkflow:
    @workflow.run
    async def run(self, task: dict) -> dict:
        # LLM call with appropriate retry
        llm_result = await workflow.execute_activity(
            llm_activity,
            task,
            start_to_close_timeout=timedelta(minutes=5),
            retry_policy=RETRY_POLICIES["llm_call"]
        )

        # API call with aggressive retry
        api_result = await workflow.execute_activity(
            api_activity,
            llm_result,
            start_to_close_timeout=timedelta(seconds=30),
            retry_policy=RETRY_POLICIES["external_api"]
        )

        return {"llm": llm_result, "api": api_result}
```

### Activity Error Wrapping

```python
from temporalio import activity
from temporalio.exceptions import ApplicationError

class AgentError(Exception):
    """Base agent error"""
    pass

class AgentTimeoutError(AgentError):
    """Agent execution timeout"""
    pass

class AgentValidationError(AgentError):
    """Input validation failed"""
    pass

@activity.defn
async def wrapped_agent_activity(input: dict) -> dict:
    """Activity with proper error wrapping"""
    try:
        # Validate input
        if not input.get("task"):
            raise AgentValidationError("Task is required")

        # Execute agent
        result = await agent.execute(input["task"])
        return result

    except AgentValidationError as e:
        # Non-retryable validation error
        raise ApplicationError(
            str(e),
            type="ValidationError",
            non_retryable=True
        )

    except AgentTimeoutError as e:
        # Retryable timeout
        raise ApplicationError(
            str(e),
            type="TimeoutError",
            non_retryable=False
        )

    except Exception as e:
        # Classify unknown errors
        classified = ErrorClassifier.classify(e)
        raise ApplicationError(
            classified.message,
            type=classified.category.value,
            non_retryable=not classified.retryable
        )
```

## Fallback Strategies

### Graceful Degradation

```python
@workflow.defn
class FallbackWorkflow:
    @workflow.run
    async def run(self, task: dict) -> dict:
        # Try primary agent
        try:
            return await workflow.execute_activity(
                primary_agent_activity,
                task,
                start_to_close_timeout=timedelta(minutes=5),
                retry_policy=RetryPolicy(maximum_attempts=3)
            )
        except ActivityError:
            workflow.logger.warning("Primary agent failed, trying fallback")

        # Try fallback agent
        try:
            return await workflow.execute_activity(
                fallback_agent_activity,
                task,
                start_to_close_timeout=timedelta(minutes=5),
                retry_policy=RetryPolicy(maximum_attempts=2)
            )
        except ActivityError:
            workflow.logger.warning("Fallback agent failed, using static response")

        # Static fallback
        return {
            "status": "degraded",
            "message": "Service temporarily unavailable",
            "cached_response": await self._get_cached_response(task)
        }
```

### Circuit Breaker in Workflow

```python
@workflow.defn
class CircuitBreakerWorkflow:
    """Workflow with circuit breaker logic"""

    def __init__(self):
        self.failure_count = 0
        self.last_failure = None
        self.circuit_open = False

    @workflow.run
    async def run(self, task: dict) -> dict:
        # Check circuit state
        if self.circuit_open:
            if await self._should_attempt_reset():
                self.circuit_open = False
            else:
                return {"status": "circuit_open", "message": "Service unavailable"}

        try:
            result = await workflow.execute_activity(
                agent_activity,
                task,
                start_to_close_timeout=timedelta(minutes=5)
            )

            # Reset on success
            self.failure_count = 0
            return result

        except ActivityError as e:
            self.failure_count += 1
            self.last_failure = workflow.now()

            # Open circuit after threshold
            if self.failure_count >= 5:
                self.circuit_open = True
                workflow.logger.warning("Circuit breaker opened")

            raise

    async def _should_attempt_reset(self) -> bool:
        """Check if enough time passed to attempt reset"""
        if self.last_failure is None:
            return True
        elapsed = workflow.now() - self.last_failure
        return elapsed > timedelta(minutes=5)
```

## Error Recovery

### Continue-As-New for Long Workflows

```python
@workflow.defn
class RecoverableWorkflow:
    """Workflow that can recover using continue-as-new"""

    def __init__(self):
        self.processed_items = []
        self.errors = []

    @workflow.run
    async def run(self, input: dict) -> dict:
        items = input.get("items", [])
        start_index = input.get("start_index", 0)

        for i, item in enumerate(items[start_index:], start=start_index):
            try:
                result = await workflow.execute_activity(
                    process_item_activity,
                    item,
                    start_to_close_timeout=timedelta(minutes=5)
                )
                self.processed_items.append(result)

            except ActivityError as e:
                self.errors.append({"index": i, "error": str(e)})

                # If too many errors, pause and continue later
                if len(self.errors) > 10:
                    await workflow.continue_as_new({
                        "items": items,
                        "start_index": i + 1,
                        "previous_results": self.processed_items,
                        "previous_errors": self.errors
                    })

            # Prevent history from growing too large
            if len(self.processed_items) % 100 == 0:
                await workflow.continue_as_new({
                    "items": items,
                    "start_index": i + 1,
                    "previous_results": self.processed_items
                })

        return {
            "processed": self.processed_items,
            "errors": self.errors
        }
```

### Manual Intervention

```python
@workflow.defn
class InterventionWorkflow:
    """Workflow that can be manually corrected"""

    def __init__(self):
        self.status = "running"
        self.error_details = None
        self.manual_resolution = None

    @workflow.run
    async def run(self, task: dict) -> dict:
        try:
            result = await workflow.execute_activity(
                agent_activity,
                task,
                start_to_close_timeout=timedelta(minutes=10)
            )
            return result

        except ActivityError as e:
            self.status = "awaiting_intervention"
            self.error_details = str(e)

            # Wait for manual resolution
            await workflow.wait_condition(
                lambda: self.manual_resolution is not None
            )

            if self.manual_resolution.get("retry"):
                # Retry with corrected input
                return await self._retry_with_correction(
                    self.manual_resolution.get("corrected_input", task)
                )

            if self.manual_resolution.get("skip"):
                return {"status": "skipped", "reason": "manual override"}

            if self.manual_resolution.get("manual_result"):
                return self.manual_resolution["manual_result"]

            raise

    @workflow.signal
    async def resolve_error(self, resolution: dict):
        """Signal to resolve error manually"""
        self.manual_resolution = resolution

    @workflow.query
    def get_error_details(self) -> dict:
        return {
            "status": self.status,
            "error": self.error_details
        }
```

## Monitoring and Alerting

```python
from temporalio import activity

@activity.defn
async def monitored_activity(input: dict) -> dict:
    """Activity with error monitoring"""
    start_time = datetime.utcnow()
    activity_info = activity.info()

    try:
        result = await execute_task(input)

        # Record success metrics
        await metrics.record_success(
            activity_name=activity_info.activity_type,
            duration=(datetime.utcnow() - start_time).total_seconds()
        )

        return result

    except Exception as e:
        # Record error metrics
        await metrics.record_error(
            activity_name=activity_info.activity_type,
            error_type=type(e).__name__,
            attempt=activity_info.attempt
        )

        # Alert on repeated failures
        if activity_info.attempt >= 3:
            await alerting.send_alert(
                severity="high",
                message=f"Activity {activity_info.activity_type} failing repeatedly",
                details={
                    "workflow_id": activity_info.workflow_id,
                    "attempt": activity_info.attempt,
                    "error": str(e)
                }
            )

        raise
```

## Summary

| Strategy | Use Case | Complexity |
|----------|----------|------------|
| Retry Policy | Transient errors | Low |
| Error Classification | Smart handling | Medium |
| Fallback | Service degradation | Medium |
| Circuit Breaker | Protect dependencies | Medium |
| Continue-As-New | Long workflows | Low |
| Manual Intervention | Complex errors | High |
