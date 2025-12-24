---
sidebar_position: 3
title: State Machines
description: Implementing complex state machines with LangGraph
---

# State Machines

## Overview

LangGraph's StateGraph can implement sophisticated state machines for managing complex agent workflows. This document covers patterns for building robust, maintainable state machines.

## State Machine Fundamentals

### Basic State Machine

```python
from langgraph.graph import StateGraph, START, END
from typing import TypedDict, Literal
from enum import Enum

class WorkflowStatus(str, Enum):
    DRAFT = "draft"
    REVIEW = "review"
    APPROVED = "approved"
    PUBLISHED = "published"
    REJECTED = "rejected"

class DocumentState(TypedDict):
    document_id: str
    content: str
    status: WorkflowStatus
    reviewer: str | None
    feedback: str | None
    version: int

def get_current_status(state: DocumentState) -> str:
    return state["status"].value

def transition_from_draft(
    state: DocumentState
) -> Literal["review", "reject"]:
    """Transition from draft state"""
    if validate_content(state["content"]):
        return "review"
    return "reject"

def transition_from_review(
    state: DocumentState
) -> Literal["approve", "revise", "reject"]:
    """Transition from review state"""
    if state.get("feedback") == "approved":
        return "approve"
    elif state.get("feedback") == "needs_revision":
        return "revise"
    return "reject"

# Build state machine
graph = StateGraph(DocumentState)

# State nodes
graph.add_node("draft", draft_handler)
graph.add_node("review", review_handler)
graph.add_node("approved", approve_handler)
graph.add_node("published", publish_handler)
graph.add_node("rejected", reject_handler)
graph.add_node("revision", revision_handler)

# Transitions
graph.add_edge(START, "draft")

graph.add_conditional_edges(
    "draft",
    transition_from_draft,
    {"review": "review", "reject": "rejected"}
)

graph.add_conditional_edges(
    "review",
    transition_from_review,
    {"approve": "approved", "revise": "revision", "reject": "rejected"}
)

graph.add_edge("revision", "draft")
graph.add_edge("approved", "published")
graph.add_edge("published", END)
graph.add_edge("rejected", END)
```

### State Machine Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Document Workflow State Machine                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│                         ┌──────────────┐                                    │
│              ┌─────────►│   REVISION   │──────────┐                        │
│              │          └──────────────┘          │                         │
│              │                                    │                         │
│              │ needs_revision                     │ revised                 │
│              │                                    ▼                         │
│   ┌──────────┴──┐   valid    ┌──────────┐   ┌──────────┐                   │
│   │    DRAFT    │───────────►│  REVIEW  │   │  DRAFT   │                   │
│   └──────┬──────┘            └────┬─────┘   └──────────┘                   │
│          │                        │                                         │
│          │ invalid                │                                         │
│          │                 ┌──────┼──────┐                                  │
│          │                 │      │      │                                  │
│          │          rejected   approved  │                                  │
│          │                 │      │      │                                  │
│          ▼                 ▼      ▼      │                                  │
│   ┌──────────┐      ┌──────────┐ ┌──────────┐                              │
│   │ REJECTED │      │ REJECTED │ │ APPROVED │                              │
│   └──────────┘      └──────────┘ └────┬─────┘                              │
│                                       │                                     │
│                                       │ publish                             │
│                                       ▼                                     │
│                                ┌──────────┐                                 │
│                                │PUBLISHED │                                 │
│                                └──────────┘                                 │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Hierarchical State Machines

### Parent-Child States

```python
from dataclasses import dataclass
from typing import Optional

@dataclass
class HierarchicalState:
    """State that supports parent-child relationships"""
    parent: Optional[str] = None
    children: list[str] = None

class TaskState(TypedDict):
    task_id: str
    phase: str  # "planning", "execution", "completion"
    sub_phase: str  # Nested state within phase
    data: dict

# Phase: Planning
PLANNING_SUBSTATES = ["gather_requirements", "define_scope", "create_plan"]

# Phase: Execution
EXECUTION_SUBSTATES = ["implement", "test", "review"]

# Phase: Completion
COMPLETION_SUBSTATES = ["deploy", "document", "handoff"]

def get_next_substate(
    current_phase: str,
    current_substate: str
) -> tuple[str, str]:
    """Get next state in hierarchy"""
    phase_substates = {
        "planning": PLANNING_SUBSTATES,
        "execution": EXECUTION_SUBSTATES,
        "completion": COMPLETION_SUBSTATES
    }

    substates = phase_substates[current_phase]
    current_idx = substates.index(current_substate)

    if current_idx < len(substates) - 1:
        # Next substate in same phase
        return current_phase, substates[current_idx + 1]
    else:
        # Transition to next phase
        phases = list(phase_substates.keys())
        phase_idx = phases.index(current_phase)

        if phase_idx < len(phases) - 1:
            next_phase = phases[phase_idx + 1]
            return next_phase, phase_substates[next_phase][0]
        else:
            return "completed", "done"

# Implementation
graph = StateGraph(TaskState)

# Planning phase nodes
graph.add_node("planning_gather", gather_requirements_node)
graph.add_node("planning_scope", define_scope_node)
graph.add_node("planning_create", create_plan_node)

# Execution phase nodes
graph.add_node("execution_implement", implement_node)
graph.add_node("execution_test", test_node)
graph.add_node("execution_review", review_node)

# Completion phase nodes
graph.add_node("completion_deploy", deploy_node)
graph.add_node("completion_document", document_node)
graph.add_node("completion_handoff", handoff_node)

# Wire up hierarchical transitions
# Planning flow
graph.add_edge(START, "planning_gather")
graph.add_edge("planning_gather", "planning_scope")
graph.add_edge("planning_scope", "planning_create")

# Planning -> Execution transition
graph.add_edge("planning_create", "execution_implement")

# Execution flow
graph.add_edge("execution_implement", "execution_test")
graph.add_edge("execution_test", "execution_review")

# Execution -> Completion transition
graph.add_edge("execution_review", "completion_deploy")

# Completion flow
graph.add_edge("completion_deploy", "completion_document")
graph.add_edge("completion_document", "completion_handoff")
graph.add_edge("completion_handoff", END)
```

## State Context and Guards

### Guard Conditions

```python
from typing import Callable

class Guard:
    """Condition that must be true for transition"""

    def __init__(self, condition: Callable[[dict], bool], message: str):
        self.condition = condition
        self.message = message

    def check(self, state: dict) -> bool:
        return self.condition(state)

# Define guards
has_sufficient_data = Guard(
    lambda s: len(s.get("data", [])) >= 10,
    "Requires at least 10 data points"
)

has_approval = Guard(
    lambda s: s.get("approved", False),
    "Requires approval"
)

under_budget = Guard(
    lambda s: s.get("cost", 0) < s.get("budget", float('inf')),
    "Must be under budget"
)

def guarded_transition(
    state: dict,
    guards: list[Guard]
) -> tuple[bool, list[str]]:
    """Check all guards and return result with failure messages"""
    failures = []

    for guard in guards:
        if not guard.check(state):
            failures.append(guard.message)

    return len(failures) == 0, failures

async def guarded_node(state: TaskState) -> dict:
    """Node that checks guards before proceeding"""
    guards = [has_sufficient_data, has_approval, under_budget]
    can_proceed, failures = guarded_transition(state, guards)

    if not can_proceed:
        return {
            "status": "blocked",
            "block_reasons": failures
        }

    return await proceed_with_task(state)

def route_with_guards(state: TaskState) -> Literal["proceed", "blocked"]:
    """Route based on guard conditions"""
    guards = [has_sufficient_data, has_approval]
    can_proceed, _ = guarded_transition(state, guards)
    return "proceed" if can_proceed else "blocked"
```

### State Entry/Exit Actions

```python
from dataclasses import dataclass
from typing import Callable, Any

@dataclass
class StateConfig:
    """Configuration for a state including lifecycle hooks"""
    name: str
    on_enter: Callable[[dict], dict] | None = None
    on_exit: Callable[[dict], dict] | None = None
    handler: Callable[[dict], dict] | None = None

class StateMachineBuilder:
    """Builder with lifecycle hooks"""

    def __init__(self, state_type):
        self.graph = StateGraph(state_type)
        self.state_configs: dict[str, StateConfig] = {}

    def add_state(self, config: StateConfig):
        """Add state with lifecycle hooks"""
        self.state_configs[config.name] = config

        async def state_handler(state: dict) -> dict:
            updates = {}

            # On Enter
            if config.on_enter:
                enter_updates = await config.on_enter(state)
                updates.update(enter_updates or {})
                state = {**state, **updates}

            # Main handler
            if config.handler:
                handler_updates = await config.handler(state)
                updates.update(handler_updates or {})
                state = {**state, **updates}

            # On Exit
            if config.on_exit:
                exit_updates = await config.on_exit(state)
                updates.update(exit_updates or {})

            return updates

        self.graph.add_node(config.name, state_handler)

# Usage
builder = StateMachineBuilder(TaskState)

builder.add_state(StateConfig(
    name="processing",
    on_enter=lambda s: {"started_at": datetime.utcnow().isoformat()},
    handler=process_task,
    on_exit=lambda s: {"completed_at": datetime.utcnow().isoformat()}
))
```

## Parallel States (Orthogonal Regions)

```python
from dataclasses import dataclass

class ParallelState(TypedDict):
    """State with parallel regions"""
    # Region 1: Main workflow
    main_status: str
    main_data: dict

    # Region 2: Monitoring
    monitoring_status: str
    health_checks: list

    # Region 3: Logging
    log_status: str
    logs: list

async def main_workflow_node(state: ParallelState) -> dict:
    """Main workflow processing"""
    # Process main workflow
    result = await process_main(state["main_data"])
    return {"main_status": "completed", "main_data": result}

async def monitoring_node(state: ParallelState) -> dict:
    """Parallel monitoring region"""
    health = await check_health()
    return {
        "monitoring_status": "active",
        "health_checks": state["health_checks"] + [health]
    }

async def logging_node(state: ParallelState) -> dict:
    """Parallel logging region"""
    log_entry = create_log_entry(state)
    return {
        "log_status": "logging",
        "logs": state["logs"] + [log_entry]
    }

# Parallel execution via fan-out pattern
graph = StateGraph(ParallelState)

graph.add_node("main", main_workflow_node)
graph.add_node("monitor", monitoring_node)
graph.add_node("log", logging_node)
graph.add_node("sync", sync_regions)

# All regions start together
graph.add_edge(START, "main")
graph.add_edge(START, "monitor")
graph.add_edge(START, "log")

# Sync at the end
graph.add_edge("main", "sync")
graph.add_edge("monitor", "sync")
graph.add_edge("log", "sync")
graph.add_edge("sync", END)
```

## Event-Driven State Machines

```python
from enum import Enum
from typing import Callable

class Event(str, Enum):
    START = "start"
    PAUSE = "pause"
    RESUME = "resume"
    COMPLETE = "complete"
    ERROR = "error"
    CANCEL = "cancel"

class EventDrivenState(TypedDict):
    current_state: str
    pending_events: list[Event]
    event_history: list[dict]
    data: dict

# Transition table
TRANSITIONS: dict[str, dict[Event, str]] = {
    "idle": {
        Event.START: "running",
    },
    "running": {
        Event.PAUSE: "paused",
        Event.COMPLETE: "completed",
        Event.ERROR: "error",
        Event.CANCEL: "cancelled",
    },
    "paused": {
        Event.RESUME: "running",
        Event.CANCEL: "cancelled",
    },
    "error": {
        Event.START: "running",  # Retry
        Event.CANCEL: "cancelled",
    },
    "completed": {},  # Terminal state
    "cancelled": {},  # Terminal state
}

async def event_processor_node(state: EventDrivenState) -> dict:
    """Process pending events and transition state"""
    current = state["current_state"]
    events = state["pending_events"]
    history = state["event_history"]

    if not events:
        return {}

    event = events[0]
    remaining = events[1:]

    # Check if transition is valid
    valid_transitions = TRANSITIONS.get(current, {})

    if event in valid_transitions:
        new_state = valid_transitions[event]
        return {
            "current_state": new_state,
            "pending_events": remaining,
            "event_history": history + [{
                "from": current,
                "to": new_state,
                "event": event.value,
                "timestamp": datetime.utcnow().isoformat()
            }]
        }
    else:
        # Invalid transition - log and skip
        return {
            "pending_events": remaining,
            "event_history": history + [{
                "event": event.value,
                "error": f"Invalid transition from {current}",
                "timestamp": datetime.utcnow().isoformat()
            }]
        }

def has_pending_events(state: EventDrivenState) -> Literal["process", "done"]:
    """Check if there are more events to process"""
    if state["pending_events"]:
        return "process"
    return "done"

graph = StateGraph(EventDrivenState)
graph.add_node("process", event_processor_node)
graph.add_node("execute", execute_state_action)

graph.add_edge(START, "process")
graph.add_conditional_edges(
    "process",
    has_pending_events,
    {"process": "process", "done": "execute"}
)
graph.add_edge("execute", END)
```

## State History

```python
from collections import deque

class HistoryState(TypedDict):
    current: str
    history: list[str]  # Stack of previous states
    max_history: int
    data: dict

async def state_with_history(
    state: HistoryState,
    next_state: str
) -> dict:
    """Transition with history tracking"""
    history = list(state["history"])
    history.append(state["current"])

    # Limit history size
    if len(history) > state["max_history"]:
        history = history[-state["max_history"]:]

    return {
        "current": next_state,
        "history": history
    }

async def go_back_node(state: HistoryState) -> dict:
    """Return to previous state"""
    if not state["history"]:
        return {}  # No history to go back to

    history = list(state["history"])
    previous = history.pop()

    return {
        "current": previous,
        "history": history
    }

def route_with_history(state: HistoryState) -> str:
    """Route based on current state or go back"""
    if state.get("go_back", False):
        return "back"
    return state["current"]

graph = StateGraph(HistoryState)
graph.add_node("back", go_back_node)
graph.add_node("state_a", state_a_handler)
graph.add_node("state_b", state_b_handler)
graph.add_node("state_c", state_c_handler)

# Can go back from any state
for state_name in ["state_a", "state_b", "state_c"]:
    graph.add_conditional_edges(
        state_name,
        route_with_history,
        {
            "back": "back",
            "state_a": "state_a",
            "state_b": "state_b",
            "state_c": "state_c"
        }
    )
```

## Testing State Machines

```python
import pytest

class TestDocumentWorkflow:
    @pytest.fixture
    def workflow(self):
        return build_document_workflow().compile()

    async def test_happy_path(self, workflow):
        """Test normal flow from draft to published"""
        initial_state = {
            "document_id": "doc-1",
            "content": "Valid content",
            "status": WorkflowStatus.DRAFT,
            "reviewer": None,
            "feedback": None,
            "version": 1
        }

        # Simulate review approval
        state_after_review = await workflow.ainvoke({
            **initial_state,
            "feedback": "approved"
        })

        assert state_after_review["status"] == WorkflowStatus.PUBLISHED

    async def test_revision_loop(self, workflow):
        """Test revision cycle"""
        initial_state = {
            "document_id": "doc-1",
            "content": "Needs work",
            "status": WorkflowStatus.DRAFT,
            "reviewer": None,
            "feedback": "needs_revision",
            "version": 1
        }

        state = await workflow.ainvoke(initial_state)

        # Should be back in draft after revision
        assert state["status"] == WorkflowStatus.DRAFT
        assert state["version"] == 2

    async def test_rejection(self, workflow):
        """Test rejection path"""
        initial_state = {
            "document_id": "doc-1",
            "content": "",  # Invalid
            "status": WorkflowStatus.DRAFT,
            "version": 1
        }

        state = await workflow.ainvoke(initial_state)
        assert state["status"] == WorkflowStatus.REJECTED
```
