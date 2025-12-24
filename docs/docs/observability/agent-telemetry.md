---
sidebar_position: 3
title: Agent Telemetry
description: Telemetry patterns specific to Multi-Agent Systems
---

# Agent Telemetry

## Agent-Specific Instrumentation

### LLM Call Instrumentation

```python
from opentelemetry import trace, metrics
from functools import wraps

tracer = trace.get_tracer("mas.llm")
meter = metrics.get_meter("mas.llm")

# LLM metrics
llm_request_duration = meter.create_histogram(
    "mas.llm.request.duration",
    unit="ms"
)
llm_tokens_prompt = meter.create_counter("mas.llm.tokens.prompt")
llm_tokens_completion = meter.create_counter("mas.llm.tokens.completion")
llm_requests_total = meter.create_counter("mas.llm.requests.total")

class InstrumentedLLMClient:
    def __init__(self, model: str):
        self.model = model

    async def generate(self, prompt: str, **kwargs) -> str:
        attributes = {
            "llm.model": self.model,
            "llm.provider": "openai"
        }

        with tracer.start_as_current_span(
            "llm.generate",
            attributes=attributes
        ) as span:
            start_time = time.time()

            try:
                response = await self._call_api(prompt, **kwargs)

                # Record token usage
                usage = response.usage
                span.set_attribute("llm.prompt_tokens", usage.prompt_tokens)
                span.set_attribute("llm.completion_tokens", usage.completion_tokens)
                span.set_attribute("llm.total_tokens", usage.total_tokens)

                llm_tokens_prompt.add(usage.prompt_tokens, attributes)
                llm_tokens_completion.add(usage.completion_tokens, attributes)
                llm_requests_total.add(1, {**attributes, "status": "success"})

                return response.content

            except RateLimitError as e:
                span.set_status(trace.Status(trace.StatusCode.ERROR, "rate_limited"))
                span.set_attribute("error.type", "rate_limit")
                llm_requests_total.add(1, {**attributes, "status": "rate_limited"})
                raise

            except Exception as e:
                span.record_exception(e)
                span.set_status(trace.Status(trace.StatusCode.ERROR, str(e)))
                llm_requests_total.add(1, {**attributes, "status": "error"})
                raise

            finally:
                duration_ms = (time.time() - start_time) * 1000
                llm_request_duration.record(duration_ms, attributes)
```

### Tool Execution Telemetry

```python
class InstrumentedToolExecutor:
    def __init__(self):
        self.tracer = trace.get_tracer("mas.tools")
        self.meter = metrics.get_meter("mas.tools")

        self.tool_duration = self.meter.create_histogram(
            "mas.tool.duration",
            unit="ms"
        )
        self.tool_calls = self.meter.create_counter("mas.tool.calls.total")

    async def execute_tool(self, tool_name: str, args: dict) -> any:
        attributes = {"tool.name": tool_name}

        with self.tracer.start_as_current_span(
            f"tool.{tool_name}",
            attributes=attributes
        ) as span:
            span.set_attribute("tool.args", str(args)[:500])
            start_time = time.time()

            try:
                tool = self.get_tool(tool_name)
                result = await tool.execute(**args)

                span.set_attribute("tool.result_size", len(str(result)))
                self.tool_calls.add(1, {**attributes, "status": "success"})

                return result

            except ToolError as e:
                span.record_exception(e)
                span.set_status(trace.Status(trace.StatusCode.ERROR, str(e)))
                self.tool_calls.add(1, {
                    **attributes,
                    "status": "error",
                    "error_type": type(e).__name__
                })
                raise

            finally:
                duration_ms = (time.time() - start_time) * 1000
                self.tool_duration.record(duration_ms, attributes)
```

### Conversation Telemetry

```python
class ConversationTelemetry:
    def __init__(self):
        self.tracer = trace.get_tracer("mas.conversation")
        self.meter = metrics.get_meter("mas.conversation")

        self.conversation_duration = self.meter.create_histogram(
            "mas.conversation.duration",
            unit="s"
        )
        self.conversation_turns = self.meter.create_histogram(
            "mas.conversation.turns"
        )
        self.active_conversations = self.meter.create_up_down_counter(
            "mas.conversations.active"
        )

    @contextmanager
    def track_conversation(self, conversation_id: str):
        """Context manager for tracking entire conversation"""
        attributes = {"conversation.id": conversation_id}

        with self.tracer.start_as_current_span(
            "conversation",
            attributes=attributes
        ) as span:
            self.active_conversations.add(1)
            start_time = time.time()
            turn_count = 0

            try:
                yield ConversationTracker(span, lambda: turn_count)
            finally:
                self.active_conversations.add(-1)
                duration_s = time.time() - start_time
                self.conversation_duration.record(duration_s, attributes)
                self.conversation_turns.record(turn_count, attributes)

class ConversationTracker:
    def __init__(self, span, get_turn_count):
        self.span = span
        self.get_turn_count = get_turn_count
        self.turn_count = 0

    def track_turn(self, agent_id: str, message_type: str):
        """Track individual conversation turn"""
        self.turn_count += 1
        self.span.add_event("conversation_turn", {
            "turn.number": self.turn_count,
            "turn.agent": agent_id,
            "turn.type": message_type
        })

# Usage
telemetry = ConversationTelemetry()

async def run_conversation(conversation_id: str, initial_message: str):
    with telemetry.track_conversation(conversation_id) as tracker:
        tracker.track_turn("user", "input")

        response = await agent.process(initial_message)
        tracker.track_turn("agent-001", "response")

        while needs_continuation(response):
            response = await agent.continue_conversation()
            tracker.track_turn("agent-001", "continuation")

        return response
```

## Agent Handoff Tracing

```python
class AgentHandoffTelemetry:
    def __init__(self):
        self.tracer = trace.get_tracer("mas.handoff")
        self.meter = metrics.get_meter("mas.handoff")

        self.handoff_counter = self.meter.create_counter("mas.handoffs.total")
        self.handoff_duration = self.meter.create_histogram(
            "mas.handoff.duration",
            unit="ms"
        )

    async def execute_handoff(
        self,
        from_agent: str,
        to_agent: str,
        context: dict
    ):
        attributes = {
            "handoff.from": from_agent,
            "handoff.to": to_agent
        }

        with self.tracer.start_as_current_span(
            "agent.handoff",
            attributes=attributes
        ) as span:
            start_time = time.time()

            # Add handoff context as span event
            span.add_event("handoff_initiated", {
                "context.keys": list(context.keys()),
                "context.size": len(str(context))
            })

            try:
                # Prepare context for receiving agent
                prepared_context = await self._prepare_context(context)

                # Execute handoff
                await self._transfer_to_agent(to_agent, prepared_context)

                span.add_event("handoff_completed")
                self.handoff_counter.add(1, {**attributes, "status": "success"})

            except HandoffError as e:
                span.record_exception(e)
                span.add_event("handoff_failed", {"error": str(e)})
                self.handoff_counter.add(1, {**attributes, "status": "failed"})
                raise

            finally:
                duration_ms = (time.time() - start_time) * 1000
                self.handoff_duration.record(duration_ms, attributes)
```

## Workflow Telemetry

```python
class WorkflowTelemetry:
    def __init__(self):
        self.tracer = trace.get_tracer("mas.workflow")
        self.meter = metrics.get_meter("mas.workflow")

        self.workflow_duration = self.meter.create_histogram(
            "mas.workflow.duration",
            unit="s"
        )
        self.workflow_steps = self.meter.create_histogram(
            "mas.workflow.steps"
        )
        self.active_workflows = self.meter.create_up_down_counter(
            "mas.workflows.active"
        )

    def instrument_workflow(self, workflow_class):
        """Decorator to instrument a workflow class"""
        original_run = workflow_class.run

        @wraps(original_run)
        async def instrumented_run(self, *args, **kwargs):
            workflow_id = getattr(self, 'workflow_id', 'unknown')
            attributes = {
                "workflow.id": workflow_id,
                "workflow.type": workflow_class.__name__
            }

            with self.tracer.start_as_current_span(
                f"workflow.{workflow_class.__name__}",
                attributes=attributes
            ) as span:
                self.active_workflows.add(1)
                start_time = time.time()
                step_count = 0

                try:
                    # Inject step tracking
                    original_execute_step = getattr(self, '_execute_step', None)
                    if original_execute_step:
                        async def tracked_execute_step(*args, **kwargs):
                            nonlocal step_count
                            step_count += 1
                            with self.tracer.start_as_current_span(
                                f"workflow.step.{step_count}"
                            ):
                                return await original_execute_step(*args, **kwargs)
                        self._execute_step = tracked_execute_step

                    result = await original_run(self, *args, **kwargs)
                    span.set_status(trace.Status(trace.StatusCode.OK))
                    return result

                except Exception as e:
                    span.record_exception(e)
                    span.set_status(trace.Status(trace.StatusCode.ERROR, str(e)))
                    raise

                finally:
                    self.active_workflows.add(-1)
                    duration_s = time.time() - start_time
                    self.workflow_duration.record(duration_s, attributes)
                    self.workflow_steps.record(step_count, attributes)

        workflow_class.run = instrumented_run
        return workflow_class
```

## Custom Semantic Conventions

```python
# MAS-specific semantic conventions
class MASSemanticConventions:
    # Agent attributes
    AGENT_ID = "mas.agent.id"
    AGENT_TYPE = "mas.agent.type"
    AGENT_MODEL = "mas.agent.model"

    # Task attributes
    TASK_ID = "mas.task.id"
    TASK_TYPE = "mas.task.type"
    TASK_PRIORITY = "mas.task.priority"

    # Conversation attributes
    CONVERSATION_ID = "mas.conversation.id"
    CONVERSATION_TURN = "mas.conversation.turn"

    # LLM attributes
    LLM_MODEL = "mas.llm.model"
    LLM_PROVIDER = "mas.llm.provider"
    LLM_TOKENS_PROMPT = "mas.llm.tokens.prompt"
    LLM_TOKENS_COMPLETION = "mas.llm.tokens.completion"

    # Tool attributes
    TOOL_NAME = "mas.tool.name"
    TOOL_RESULT_SIZE = "mas.tool.result_size"

def create_agent_span(agent_id: str, operation: str, **extra_attrs):
    """Helper to create spans with standard attributes"""
    return tracer.start_as_current_span(
        operation,
        attributes={
            MASSemanticConventions.AGENT_ID: agent_id,
            **extra_attrs
        }
    )
```

## Summary

| Telemetry Type | Key Metrics | Span Attributes |
|---------------|-------------|-----------------|
| LLM Calls | latency, tokens, errors | model, tokens, status |
| Tool Execution | duration, success rate | tool name, args |
| Conversation | turns, duration | conversation_id, agents |
| Handoff | count, duration | from/to agents |
| Workflow | steps, duration | workflow_id, type |
