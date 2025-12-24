---
sidebar_position: 5
title: Human-in-the-Loop
description: Implementing human oversight and interaction in LangGraph workflows
---

# Human-in-the-Loop

## Overview

Human-in-the-loop (HITL) patterns enable human oversight, approval, and intervention in automated agent workflows. LangGraph provides built-in support for interrupting workflows and waiting for human input.

## Interrupt Patterns

### Basic Interrupt

```python
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt

class ApprovalState(TypedDict):
    task: str
    proposal: str
    approved: bool | None
    feedback: str | None

async def generate_proposal_node(state: ApprovalState) -> dict:
    """Generate proposal for human review"""
    proposal = await llm.ainvoke(
        f"Create a proposal for: {state['task']}"
    )
    return {"proposal": proposal.content}

async def await_approval_node(state: ApprovalState) -> dict:
    """Interrupt and wait for human approval"""
    # This will pause execution
    approval = interrupt({
        "type": "approval_request",
        "proposal": state["proposal"],
        "message": "Please review and approve this proposal"
    })

    return {
        "approved": approval.get("approved", False),
        "feedback": approval.get("feedback")
    }

async def execute_node(state: ApprovalState) -> dict:
    """Execute after approval"""
    if not state["approved"]:
        return {"result": "Rejected - not executed"}

    result = await execute_task(state["proposal"])
    return {"result": result}

# Build graph
graph = StateGraph(ApprovalState)
graph.add_node("generate", generate_proposal_node)
graph.add_node("approval", await_approval_node)
graph.add_node("execute", execute_node)

graph.add_edge(START, "generate")
graph.add_edge("generate", "approval")
graph.add_edge("approval", "execute")
graph.add_edge("execute", END)

app = graph.compile(checkpointer=checkpointer)
```

### Handling Interrupts

```python
# Start workflow
config = {"configurable": {"thread_id": "task-123"}}

# First invocation - will interrupt at approval
result = await app.ainvoke(
    {"task": "Deploy new feature"},
    config=config
)

# Check if interrupted
state = await app.aget_state(config)
if state.next:  # Has pending nodes
    print("Waiting for approval...")
    print(f"Proposal: {state.values['proposal']}")

# Resume with approval
resume_result = await app.ainvoke(
    None,  # No new input
    config=config,
    # Provide the interrupt response
    interrupt_before=[],
    interrupt_after=[],
    # Pass approval as command
    command={
        "resume": {
            "approved": True,
            "feedback": "Looks good!"
        }
    }
)
```

### Interrupt Before/After Nodes

```python
# Interrupt BEFORE specific nodes
app = graph.compile(
    checkpointer=checkpointer,
    interrupt_before=["execute", "delete"]  # Pause before these
)

# Interrupt AFTER specific nodes
app = graph.compile(
    checkpointer=checkpointer,
    interrupt_after=["generate"]  # Pause after generation
)

# Both
app = graph.compile(
    checkpointer=checkpointer,
    interrupt_before=["dangerous_action"],
    interrupt_after=["proposal_generation"]
)
```

## Approval Workflows

### Multi-Level Approval

```python
from enum import Enum

class ApprovalLevel(str, Enum):
    MANAGER = "manager"
    DIRECTOR = "director"
    VP = "vp"

class MultiApprovalState(TypedDict):
    request: str
    amount: float
    approvals: dict[str, bool]
    current_level: ApprovalLevel
    fully_approved: bool

def get_required_levels(amount: float) -> list[ApprovalLevel]:
    """Determine required approval levels based on amount"""
    if amount < 1000:
        return [ApprovalLevel.MANAGER]
    elif amount < 10000:
        return [ApprovalLevel.MANAGER, ApprovalLevel.DIRECTOR]
    else:
        return [ApprovalLevel.MANAGER, ApprovalLevel.DIRECTOR, ApprovalLevel.VP]

async def request_approval_node(state: MultiApprovalState) -> dict:
    """Request approval at current level"""
    approval = interrupt({
        "type": "approval_request",
        "level": state["current_level"].value,
        "request": state["request"],
        "amount": state["amount"],
        "previous_approvals": state["approvals"]
    })

    approvals = dict(state["approvals"])
    approvals[state["current_level"].value] = approval["approved"]

    return {"approvals": approvals}

def route_approval(state: MultiApprovalState) -> str:
    """Route based on approval status"""
    required = get_required_levels(state["amount"])
    current_idx = required.index(state["current_level"])

    # Check if current level approved
    if not state["approvals"].get(state["current_level"].value, False):
        return "rejected"

    # Check if more approvals needed
    if current_idx < len(required) - 1:
        return "next_level"

    return "approved"

async def advance_level_node(state: MultiApprovalState) -> dict:
    """Advance to next approval level"""
    required = get_required_levels(state["amount"])
    current_idx = required.index(state["current_level"])
    next_level = required[current_idx + 1]
    return {"current_level": next_level}

graph = StateGraph(MultiApprovalState)
graph.add_node("request", request_approval_node)
graph.add_node("advance", advance_level_node)
graph.add_node("execute", execute_request)
graph.add_node("reject", handle_rejection)

graph.add_edge(START, "request")
graph.add_conditional_edges(
    "request",
    route_approval,
    {
        "next_level": "advance",
        "approved": "execute",
        "rejected": "reject"
    }
)
graph.add_edge("advance", "request")
graph.add_edge("execute", END)
graph.add_edge("reject", END)
```

### Timeout and Escalation

```python
from datetime import datetime, timedelta

class TimeoutState(TypedDict):
    request: str
    requested_at: str
    timeout_hours: int
    escalated: bool
    response: dict | None

async def check_timeout(state: TimeoutState) -> dict:
    """Check if approval request has timed out"""
    requested = datetime.fromisoformat(state["requested_at"])
    timeout = timedelta(hours=state["timeout_hours"])

    if datetime.utcnow() - requested > timeout:
        return {"escalated": True}
    return {}

async def request_with_timeout_node(state: TimeoutState) -> dict:
    """Request approval with timeout handling"""
    try:
        # Interrupt with timeout
        response = interrupt(
            {
                "type": "approval_request",
                "request": state["request"],
                "timeout_at": (
                    datetime.fromisoformat(state["requested_at"]) +
                    timedelta(hours=state["timeout_hours"])
                ).isoformat()
            },
            timeout=state["timeout_hours"] * 3600
        )
        return {"response": response}
    except TimeoutError:
        return {"escalated": True}

async def escalate_node(state: TimeoutState) -> dict:
    """Escalate to next level after timeout"""
    # Notify escalation
    await notify_escalation(state["request"])
    return {"escalated": True}
```

## Interactive Feedback Loops

### Iterative Refinement

```python
class RefinementState(TypedDict):
    task: str
    draft: str
    feedback: list[str]
    iteration: int
    max_iterations: int
    accepted: bool

async def generate_draft_node(state: RefinementState) -> dict:
    """Generate or refine draft based on feedback"""
    if state["iteration"] == 0:
        # Initial generation
        prompt = f"Create: {state['task']}"
    else:
        # Refinement based on feedback
        prompt = f"""
        Original task: {state['task']}
        Current draft: {state['draft']}
        Feedback: {state['feedback'][-1]}

        Please revise the draft based on the feedback.
        """

    draft = await llm.ainvoke(prompt)
    return {
        "draft": draft.content,
        "iteration": state["iteration"] + 1
    }

async def collect_feedback_node(state: RefinementState) -> dict:
    """Collect human feedback on draft"""
    response = interrupt({
        "type": "feedback_request",
        "draft": state["draft"],
        "iteration": state["iteration"],
        "message": "Please review and provide feedback, or accept the draft"
    })

    if response.get("accept", False):
        return {"accepted": True}

    return {
        "feedback": state["feedback"] + [response.get("feedback", "")],
        "accepted": False
    }

def should_continue(state: RefinementState) -> str:
    """Check if should continue refining"""
    if state["accepted"]:
        return "done"
    if state["iteration"] >= state["max_iterations"]:
        return "max_reached"
    return "refine"

graph = StateGraph(RefinementState)
graph.add_node("generate", generate_draft_node)
graph.add_node("feedback", collect_feedback_node)
graph.add_node("finalize", finalize_node)

graph.add_edge(START, "generate")
graph.add_edge("generate", "feedback")
graph.add_conditional_edges(
    "feedback",
    should_continue,
    {
        "refine": "generate",
        "done": "finalize",
        "max_reached": "finalize"
    }
)
graph.add_edge("finalize", END)
```

### Human-Agent Collaboration

```python
class CollaborationState(TypedDict):
    task: str
    messages: list[dict]
    mode: str  # "agent" or "human"
    completed: bool

async def agent_turn_node(state: CollaborationState) -> dict:
    """Agent takes action or requests human input"""
    messages = state["messages"]

    response = await agent_llm.ainvoke(
        messages + [{
            "role": "system",
            "content": """You are collaborating with a human.
            If you need human input, end your message with [REQUEST_INPUT].
            If the task is complete, end with [COMPLETE]."""
        }]
    )

    content = response.content
    new_messages = messages + [{"role": "assistant", "content": content}]

    if "[REQUEST_INPUT]" in content:
        return {"messages": new_messages, "mode": "human"}
    elif "[COMPLETE]" in content:
        return {"messages": new_messages, "completed": True}
    else:
        return {"messages": new_messages, "mode": "agent"}

async def human_turn_node(state: CollaborationState) -> dict:
    """Wait for human input"""
    response = interrupt({
        "type": "collaboration",
        "context": state["messages"],
        "message": "Agent is requesting your input"
    })

    new_messages = state["messages"] + [
        {"role": "user", "content": response["message"]}
    ]

    return {"messages": new_messages, "mode": "agent"}

def route_turn(state: CollaborationState) -> str:
    if state["completed"]:
        return "done"
    return state["mode"]

graph = StateGraph(CollaborationState)
graph.add_node("agent", agent_turn_node)
graph.add_node("human", human_turn_node)
graph.add_node("complete", complete_node)

graph.add_edge(START, "agent")
graph.add_conditional_edges(
    "agent",
    route_turn,
    {"agent": "agent", "human": "human", "done": "complete"}
)
graph.add_edge("human", "agent")
graph.add_edge("complete", END)
```

## UI Integration

### Webhook-Based Approval

```python
from fastapi import FastAPI, HTTPException
import asyncio

app = FastAPI()
pending_approvals: dict[str, asyncio.Event] = {}
approval_responses: dict[str, dict] = {}

@app.post("/workflows/{thread_id}/start")
async def start_workflow(thread_id: str, task: str):
    """Start a workflow that may require approval"""
    config = {"configurable": {"thread_id": thread_id}}

    # Start in background
    asyncio.create_task(
        run_workflow(thread_id, task, config)
    )

    return {"status": "started", "thread_id": thread_id}

async def run_workflow(thread_id: str, task: str, config: dict):
    """Run workflow, handling interrupts via webhooks"""
    result = await workflow_app.ainvoke(
        {"task": task},
        config=config
    )

    # Check for interrupts
    state = await workflow_app.aget_state(config)
    if state.next:
        # Create pending approval
        pending_approvals[thread_id] = asyncio.Event()
        # Wait for approval via webhook
        await pending_approvals[thread_id].wait()
        # Resume with response
        response = approval_responses.pop(thread_id)
        await workflow_app.ainvoke(
            None,
            config=config,
            command={"resume": response}
        )

@app.get("/workflows/{thread_id}/status")
async def get_status(thread_id: str):
    """Get workflow status"""
    config = {"configurable": {"thread_id": thread_id}}
    state = await workflow_app.aget_state(config)

    if state.next:
        return {
            "status": "pending_approval",
            "pending_node": state.next[0],
            "data": state.values
        }
    return {"status": "complete", "result": state.values}

@app.post("/workflows/{thread_id}/approve")
async def approve(thread_id: str, approved: bool, feedback: str = None):
    """Submit approval decision"""
    if thread_id not in pending_approvals:
        raise HTTPException(404, "No pending approval")

    approval_responses[thread_id] = {
        "approved": approved,
        "feedback": feedback
    }
    pending_approvals[thread_id].set()

    return {"status": "approval_submitted"}
```

### Real-Time Updates

```python
from fastapi import WebSocket
import json

@app.websocket("/workflows/{thread_id}/ws")
async def workflow_websocket(websocket: WebSocket, thread_id: str):
    """WebSocket for real-time workflow updates"""
    await websocket.accept()

    config = {"configurable": {"thread_id": thread_id}}

    # Stream workflow execution
    async for event in workflow_app.astream(
        {"task": initial_task},
        config=config,
        stream_mode="updates"
    ):
        await websocket.send_json({
            "type": "update",
            "node": list(event.keys())[0],
            "data": event
        })

        # Check for interrupt
        state = await workflow_app.aget_state(config)
        if state.next:
            await websocket.send_json({
                "type": "interrupt",
                "pending_node": state.next[0],
                "message": "Approval required"
            })

            # Wait for response
            response = await websocket.receive_json()
            if response["type"] == "approval":
                await workflow_app.ainvoke(
                    None,
                    config=config,
                    command={"resume": response["data"]}
                )

    await websocket.send_json({"type": "complete"})
    await websocket.close()
```

## Summary

| Pattern | Use Case | Complexity |
|---------|----------|------------|
| Basic Interrupt | Simple approval | Low |
| Multi-Level | Hierarchical approval | Medium |
| Timeout/Escalation | SLA-bound workflows | Medium |
| Iterative Refinement | Quality improvement | Medium |
| Collaboration | Joint human-agent work | High |
| Webhook Integration | Async approvals | Medium |
| WebSocket | Real-time interaction | High |
