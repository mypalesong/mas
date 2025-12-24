---
sidebar_position: 2
title: Graph Architecture
description: Designing effective graph architectures in LangGraph
---

# Graph Architecture

## Graph Topology Patterns

### Linear Pipeline

The simplest pattern: sequential execution of nodes.

```python
from langgraph.graph import StateGraph, START, END

class PipelineState(TypedDict):
    input: str
    step1_output: str
    step2_output: str
    final_output: str

graph = StateGraph(PipelineState)

graph.add_node("extract", extract_info)
graph.add_node("transform", transform_data)
graph.add_node("load", load_result)

graph.add_edge(START, "extract")
graph.add_edge("extract", "transform")
graph.add_edge("transform", "load")
graph.add_edge("load", END)

"""
┌─────┐   ┌─────────┐   ┌───────────┐   ┌──────┐   ┌─────┐
│START│──►│ extract │──►│ transform │──►│ load │──►│ END │
└─────┘   └─────────┘   └───────────┘   └──────┘   └─────┘
"""
```

### Fan-Out / Fan-In

Parallel execution with aggregation.

```python
class ParallelState(TypedDict):
    query: str
    web_results: list
    doc_results: list
    code_results: list
    combined: list

graph = StateGraph(ParallelState)

# Research nodes (run in parallel)
graph.add_node("search_web", search_web)
graph.add_node("search_docs", search_docs)
graph.add_node("search_code", search_code)

# Aggregation node
graph.add_node("combine", combine_results)

# Fan-out from START
graph.add_edge(START, "search_web")
graph.add_edge(START, "search_docs")
graph.add_edge(START, "search_code")

# Fan-in to combine
graph.add_edge("search_web", "combine")
graph.add_edge("search_docs", "combine")
graph.add_edge("search_code", "combine")

graph.add_edge("combine", END)

"""
              ┌────────────┐
         ┌───►│ search_web │───┐
         │    └────────────┘   │
┌─────┐  │    ┌────────────┐   │    ┌─────────┐   ┌─────┐
│START│──┼───►│search_docs │───┼───►│ combine │──►│ END │
└─────┘  │    └────────────┘   │    └─────────┘   └─────┘
         │    ┌────────────┐   │
         └───►│search_code │───┘
              └────────────┘
"""
```

### Conditional Branching

Route to different nodes based on state.

```python
from typing import Literal

class BranchState(TypedDict):
    query: str
    intent: str
    result: str

def classify_intent(state: BranchState) -> Literal["code", "research", "chat"]:
    """Classify the user intent"""
    intent = state.get("intent", "")
    if "code" in intent.lower():
        return "code"
    elif "research" in intent.lower():
        return "research"
    return "chat"

graph = StateGraph(BranchState)

graph.add_node("classifier", classify_node)
graph.add_node("code_agent", code_agent)
graph.add_node("research_agent", research_agent)
graph.add_node("chat_agent", chat_agent)
graph.add_node("respond", respond_node)

graph.add_edge(START, "classifier")
graph.add_conditional_edges(
    "classifier",
    classify_intent,
    {
        "code": "code_agent",
        "research": "research_agent",
        "chat": "chat_agent"
    }
)
graph.add_edge("code_agent", "respond")
graph.add_edge("research_agent", "respond")
graph.add_edge("chat_agent", "respond")
graph.add_edge("respond", END)

"""
                         ┌────────────┐
                    ┌───►│ code_agent │───┐
                    │    └────────────┘   │
┌──────────────┐   │    ┌──────────────┐ │    ┌─────────┐
│  classifier  │───┼───►│research_agent│─┼───►│ respond │
└──────────────┘   │    └──────────────┘ │    └─────────┘
                    │    ┌────────────┐   │
                    └───►│ chat_agent │───┘
                         └────────────┘
"""
```

### Cyclic (Loop) Pattern

Iterative refinement with loop-back.

```python
class LoopState(TypedDict):
    draft: str
    feedback: str
    iteration: int
    max_iterations: int
    is_approved: bool

def should_continue(state: LoopState) -> Literal["review", "end"]:
    """Check if we should continue iterating"""
    if state["is_approved"]:
        return "end"
    if state["iteration"] >= state["max_iterations"]:
        return "end"
    return "review"

graph = StateGraph(LoopState)

graph.add_node("generate", generate_draft)
graph.add_node("review", review_draft)
graph.add_node("revise", revise_draft)
graph.add_node("finalize", finalize_output)

graph.add_edge(START, "generate")
graph.add_edge("generate", "review")

graph.add_conditional_edges(
    "review",
    should_continue,
    {"review": "revise", "end": "finalize"}
)
graph.add_edge("revise", "review")  # Loop back
graph.add_edge("finalize", END)

"""
┌─────┐   ┌──────────┐   ┌────────┐
│START│──►│ generate │──►│ review │◄─────┐
└─────┘   └──────────┘   └───┬────┘      │
                             │           │
                  ┌──────────┴───────┐   │
                  │                  │   │
                  ▼                  ▼   │
           ┌──────────┐        ┌────────┐│
           │ finalize │        │ revise │┘
           └────┬─────┘        └────────┘
                │
                ▼
           ┌─────┐
           │ END │
           └─────┘
"""
```

### Multi-Agent Supervisor

A supervisor agent routes to worker agents.

```python
class SupervisorState(TypedDict):
    messages: Annotated[list, operator.add]
    next_agent: str
    task_complete: bool

def supervisor_router(state: SupervisorState) -> Literal[
    "researcher", "coder", "writer", "finish"
]:
    """Supervisor decides next agent"""
    return state.get("next_agent", "finish")

async def supervisor_node(state: SupervisorState) -> dict:
    """Supervisor analyzes and routes"""
    response = await supervisor_llm.ainvoke(
        f"""Analyze the current state and decide next step.
        Messages: {state['messages']}

        Options:
        - researcher: For information gathering
        - coder: For code tasks
        - writer: For content creation
        - finish: Task is complete

        Return the next agent name."""
    )
    return {"next_agent": response.content.strip()}

graph = StateGraph(SupervisorState)

graph.add_node("supervisor", supervisor_node)
graph.add_node("researcher", researcher_node)
graph.add_node("coder", coder_node)
graph.add_node("writer", writer_node)

graph.add_edge(START, "supervisor")

graph.add_conditional_edges(
    "supervisor",
    supervisor_router,
    {
        "researcher": "researcher",
        "coder": "coder",
        "writer": "writer",
        "finish": END
    }
)

# All workers return to supervisor
graph.add_edge("researcher", "supervisor")
graph.add_edge("coder", "supervisor")
graph.add_edge("writer", "supervisor")

"""
                              ┌────────────┐
                         ┌───►│ researcher │───┐
                         │    └────────────┘   │
┌─────┐   ┌────────────┐ │    ┌────────────┐   │
│START│──►│ supervisor │─┼───►│   coder    │───┤
└─────┘   └──────┬─────┘ │    └────────────┘   │
                 ▲       │    ┌────────────┐   │
                 │       └───►│   writer   │───┘
                 │            └────────────┘
                 └─────────────────────────────┘
                              │
                              ▼
                          ┌─────┐
                          │ END │
                          └─────┘
"""
```

## Subgraph Composition

### Nested Subgraphs

```python
# Define a reusable research subgraph
class ResearchState(TypedDict):
    topic: str
    sources: list
    summary: str

research_graph = StateGraph(ResearchState)
research_graph.add_node("search", search_sources)
research_graph.add_node("filter", filter_relevant)
research_graph.add_node("summarize", create_summary)
research_graph.add_edge(START, "search")
research_graph.add_edge("search", "filter")
research_graph.add_edge("filter", "summarize")
research_graph.add_edge("summarize", END)

compiled_research = research_graph.compile()

# Use in main graph
class MainState(TypedDict):
    query: str
    research_result: str
    final_answer: str

def create_research_state(state: MainState) -> ResearchState:
    """Transform main state to research state"""
    return {"topic": state["query"], "sources": [], "summary": ""}

def merge_research_result(
    main_state: MainState,
    research_result: ResearchState
) -> MainState:
    """Merge research result back to main state"""
    return {"research_result": research_result["summary"]}

async def research_wrapper(state: MainState) -> dict:
    """Wrap subgraph with state transformation"""
    research_state = create_research_state(state)
    result = await compiled_research.ainvoke(research_state)
    return merge_research_result(state, result)

main_graph = StateGraph(MainState)
main_graph.add_node("research", research_wrapper)
main_graph.add_node("answer", generate_answer)
main_graph.add_edge(START, "research")
main_graph.add_edge("research", "answer")
main_graph.add_edge("answer", END)
```

### Dynamic Subgraph Selection

```python
from typing import Callable

# Registry of specialized subgraphs
SUBGRAPH_REGISTRY: dict[str, CompiledGraph] = {
    "deep_research": compile_deep_research_graph(),
    "quick_search": compile_quick_search_graph(),
    "code_analysis": compile_code_analysis_graph(),
}

async def dynamic_subgraph_node(state: State) -> dict:
    """Dynamically select and execute subgraph"""
    # Determine which subgraph to use
    complexity = analyze_complexity(state["query"])

    if complexity > 0.8:
        subgraph_name = "deep_research"
    elif "code" in state["query"].lower():
        subgraph_name = "code_analysis"
    else:
        subgraph_name = "quick_search"

    # Execute selected subgraph
    subgraph = SUBGRAPH_REGISTRY[subgraph_name]
    result = await subgraph.ainvoke(state)

    return {
        "result": result,
        "subgraph_used": subgraph_name
    }
```

## Edge Configuration

### Edge Weights and Priorities

```python
from dataclasses import dataclass
from typing import Optional

@dataclass
class EdgeConfig:
    priority: int = 0
    timeout: Optional[float] = None
    retry_count: int = 0

# Custom graph builder with edge metadata
class EnhancedStateGraph(StateGraph):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.edge_configs: dict[tuple, EdgeConfig] = {}

    def add_edge_with_config(
        self,
        source: str,
        target: str,
        config: EdgeConfig
    ):
        self.add_edge(source, target)
        self.edge_configs[(source, target)] = config

# Usage
graph = EnhancedStateGraph(State)
graph.add_edge_with_config(
    "critical_step",
    "next_step",
    EdgeConfig(priority=10, timeout=30.0, retry_count=3)
)
```

### Conditional Edge with Multiple Conditions

```python
from typing import Sequence

def multi_condition_router(state: State) -> str:
    """Complex routing logic with multiple conditions"""
    conditions = [
        (lambda s: s["error"] is not None, "error_handler"),
        (lambda s: s["needs_human"], "human_review"),
        (lambda s: s["confidence"] < 0.5, "verification"),
        (lambda s: s["iteration"] > 5, "force_complete"),
        (lambda s: True, "continue"),  # Default
    ]

    for condition, target in conditions:
        if condition(state):
            return target

    return "continue"

graph.add_conditional_edges(
    "process",
    multi_condition_router,
    {
        "error_handler": "handle_error",
        "human_review": "wait_human",
        "verification": "verify_result",
        "force_complete": "finalize",
        "continue": "next_step"
    }
)
```

## State Channels

### Channel Types

```python
from langgraph.channels import LastValue, Topic, BinaryOperator

# LastValue: Keeps only the most recent value
class StateWithLastValue(TypedDict):
    current_agent: Annotated[str, LastValue()]

# Topic: Accumulates values in a list
class StateWithTopic(TypedDict):
    events: Annotated[list[str], Topic()]

# BinaryOperator: Custom combination logic
def merge_dicts(a: dict, b: dict) -> dict:
    return {**a, **b}

class StateWithMerge(TypedDict):
    context: Annotated[dict, BinaryOperator(merge_dicts)]
```

### Cross-Node Communication

```python
class SharedState(TypedDict):
    # Shared message channel
    messages: Annotated[list, operator.add]

    # Agent-specific channels
    researcher_notes: Annotated[list, operator.add]
    coder_outputs: Annotated[list, operator.add]

    # Coordination channel
    coordination: dict

async def researcher_node(state: SharedState) -> dict:
    """Researcher reads shared messages, writes to own channel"""
    messages = state["messages"]

    # Do research based on messages
    notes = await research(messages[-1])

    # Can also read coder outputs for context
    coder_context = state.get("coder_outputs", [])

    return {
        "researcher_notes": [notes],
        "coordination": {"last_researcher_action": "completed"}
    }
```

## Visualization

### Graph Export

```python
from langgraph.graph import StateGraph

graph = StateGraph(State)
# ... add nodes and edges ...

# Export to Mermaid
mermaid_code = graph.get_graph().draw_mermaid()
print(mermaid_code)

# Export to PNG (requires graphviz)
graph.get_graph().draw_png("graph.png")

# Get graph structure as dict
structure = graph.get_graph().to_json()
```

### Interactive Debugging

```python
# Trace execution
from langchain_core.tracers import ConsoleTracer

tracer = ConsoleTracer()

result = await app.ainvoke(
    {"query": "test"},
    config={"callbacks": [tracer]}
)

# Or use LangSmith for full tracing
import os
os.environ["LANGCHAIN_TRACING_V2"] = "true"
os.environ["LANGCHAIN_PROJECT"] = "mas-debug"
```

## Performance Optimization

### Parallel Node Execution

```python
# Nodes with no dependencies execute in parallel automatically
graph.add_edge(START, "task_a")
graph.add_edge(START, "task_b")
graph.add_edge(START, "task_c")

# These three will execute concurrently
```

### Lazy Evaluation

```python
async def lazy_node(state: State) -> dict:
    """Only compute if needed"""
    if state.get("cached_result"):
        return {}  # No-op, use cached

    result = await expensive_computation()
    return {"cached_result": result}
```

### Batching

```python
async def batched_llm_node(state: State) -> dict:
    """Batch multiple LLM calls"""
    items = state["items_to_process"]

    # Batch process
    results = await asyncio.gather(*[
        llm.ainvoke(item) for item in items
    ])

    return {"processed_items": results}
```
