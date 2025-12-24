---
sidebar_position: 1
title: LangGraph Overview
description: Introduction to LangGraph for building stateful multi-agent applications
---

# LangGraph Overview

## Introduction

LangGraph is a library for building stateful, multi-actor applications with LLMs. It extends the LangChain ecosystem with graph-based workflow orchestration, providing fine-grained control over agent interactions and state management.

## Core Concepts

### StateGraph

The fundamental building block of LangGraph is the `StateGraph`, which defines how state flows between nodes (agents/functions).

```python
from langgraph.graph import StateGraph, START, END
from typing import TypedDict, Annotated, Literal
import operator

# Define state schema
class AgentState(TypedDict):
    messages: Annotated[list, operator.add]
    current_agent: str
    task_complete: bool

# Create graph
graph = StateGraph(AgentState)

# Add nodes
graph.add_node("researcher", researcher_agent)
graph.add_node("writer", writer_agent)

# Add edges
graph.add_edge(START, "researcher")
graph.add_edge("researcher", "writer")
graph.add_edge("writer", END)

# Compile
app = graph.compile()
```

### State Annotations

LangGraph uses TypedDict with annotations to manage state updates:

```python
from typing import Annotated
import operator

class State(TypedDict):
    # Messages accumulate (using add operator)
    messages: Annotated[list, operator.add]

    # Simple replacement
    current_step: str

    # Custom reducer
    counter: Annotated[int, lambda old, new: old + new]

def custom_reducer(existing: list, new: list) -> list:
    """Custom logic for combining state"""
    # Deduplicate while preserving order
    seen = set()
    result = []
    for item in existing + new:
        if item not in seen:
            seen.add(item)
            result.append(item)
    return result

class CustomState(TypedDict):
    items: Annotated[list, custom_reducer]
```

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          LangGraph Architecture                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                           StateGraph                                 │   │
│  │                                                                      │   │
│  │   ┌─────────────────────────────────────────────────────────────┐  │   │
│  │   │                        State                                 │  │   │
│  │   │  { messages: [], context: {}, current_agent: "..." }        │  │   │
│  │   └─────────────────────────────────────────────────────────────┘  │   │
│  │                               │                                     │   │
│  │                               ▼                                     │   │
│  │   ┌─────────┐  edge   ┌─────────┐  edge   ┌─────────┐             │   │
│  │   │  START  │────────►│ Node A  │────────►│ Node B  │             │   │
│  │   └─────────┘         └─────────┘         └────┬────┘             │   │
│  │                                                │                   │   │
│  │                            ┌───────────────────┴─────────────────┐ │   │
│  │                            │    Conditional Edge                 │ │   │
│  │                            ▼                                     ▼ │   │
│  │                       ┌─────────┐                          ┌───────┴┐│   │
│  │                       │ Node C  │                          │  END   ││   │
│  │                       └─────────┘                          └────────┘│   │
│  │                                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐                │
│  │  Checkpointer  │  │   Channels     │  │    Tools       │                │
│  │  (Persistence) │  │   (Messages)   │  │  (Functions)   │                │
│  └────────────────┘  └────────────────┘  └────────────────┘                │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Key Features

### 1. Conditional Routing

```python
def route_by_intent(state: AgentState) -> Literal["research", "code", "end"]:
    """Route to different agents based on intent"""
    last_message = state["messages"][-1]

    if "research" in last_message.content.lower():
        return "research"
    elif "code" in last_message.content.lower():
        return "code"
    else:
        return "end"

graph.add_conditional_edges(
    "classifier",
    route_by_intent,
    {
        "research": "researcher",
        "code": "coder",
        "end": END
    }
)
```

### 2. Parallel Execution

```python
from langgraph.graph import StateGraph

# Parallel branches
graph.add_node("research_web", web_research)
graph.add_node("research_docs", doc_research)
graph.add_node("research_code", code_research)
graph.add_node("synthesize", synthesize_results)

# Fan-out: all research happens in parallel
graph.add_edge("start", "research_web")
graph.add_edge("start", "research_docs")
graph.add_edge("start", "research_code")

# Fan-in: wait for all to complete
graph.add_edge("research_web", "synthesize")
graph.add_edge("research_docs", "synthesize")
graph.add_edge("research_code", "synthesize")
```

### 3. Subgraphs

```python
# Create a subgraph for complex subtasks
research_subgraph = StateGraph(ResearchState)
research_subgraph.add_node("search", search_web)
research_subgraph.add_node("filter", filter_results)
research_subgraph.add_node("summarize", summarize)
research_subgraph.add_edge("search", "filter")
research_subgraph.add_edge("filter", "summarize")

compiled_research = research_subgraph.compile()

# Use subgraph as a node in main graph
main_graph = StateGraph(MainState)
main_graph.add_node("research", compiled_research)
main_graph.add_node("write", write_report)
```

### 4. Streaming

```python
# Stream node outputs
async for event in app.astream(
    {"messages": [HumanMessage(content="Research AI trends")]},
    stream_mode="values"
):
    print(event)

# Stream with updates
async for event in app.astream(
    {"messages": [HumanMessage(content="Research AI trends")]},
    stream_mode="updates"
):
    node_name = list(event.keys())[0]
    print(f"{node_name}: {event[node_name]}")

# Stream tokens from LLM
async for event in app.astream(
    {"messages": [HumanMessage(content="Research AI trends")]},
    stream_mode="messages"
):
    if hasattr(event, 'content'):
        print(event.content, end="", flush=True)
```

## Building Agents with LangGraph

### ReAct Agent Pattern

```python
from langgraph.prebuilt import create_react_agent
from langchain_openai import ChatOpenAI
from langchain_core.tools import tool

@tool
def search(query: str) -> str:
    """Search for information"""
    # Implementation
    return f"Results for: {query}"

@tool
def calculator(expression: str) -> str:
    """Calculate mathematical expression"""
    return str(eval(expression))

llm = ChatOpenAI(model="gpt-4")
tools = [search, calculator]

# Create ReAct agent
agent = create_react_agent(llm, tools)

# Run agent
result = await agent.ainvoke({
    "messages": [HumanMessage(content="What is 25 * 4?")]
})
```

### Custom Agent Node

```python
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.prompts import ChatPromptTemplate

async def agent_node(state: AgentState) -> dict:
    """Custom agent node with tool calling"""
    prompt = ChatPromptTemplate.from_messages([
        ("system", "You are a helpful research assistant."),
        ("placeholder", "{messages}")
    ])

    chain = prompt | llm.bind_tools(tools)
    response = await chain.ainvoke({"messages": state["messages"]})

    return {"messages": [response]}

async def tool_executor_node(state: AgentState) -> dict:
    """Execute tools from agent response"""
    last_message = state["messages"][-1]
    tool_messages = []

    for tool_call in last_message.tool_calls:
        tool_name = tool_call["name"]
        tool_args = tool_call["args"]

        # Find and execute tool
        tool = next(t for t in tools if t.name == tool_name)
        result = await tool.ainvoke(tool_args)

        tool_messages.append(
            ToolMessage(
                content=str(result),
                tool_call_id=tool_call["id"]
            )
        )

    return {"messages": tool_messages}

def should_continue(state: AgentState) -> Literal["tools", "end"]:
    """Check if agent wants to use tools"""
    last_message = state["messages"][-1]

    if hasattr(last_message, 'tool_calls') and last_message.tool_calls:
        return "tools"
    return "end"

# Build graph
graph = StateGraph(AgentState)
graph.add_node("agent", agent_node)
graph.add_node("tools", tool_executor_node)

graph.add_edge(START, "agent")
graph.add_conditional_edges(
    "agent",
    should_continue,
    {"tools": "tools", "end": END}
)
graph.add_edge("tools", "agent")  # Loop back

app = graph.compile()
```

## Integration with LangChain

```python
from langchain_openai import ChatOpenAI
from langchain_anthropic import ChatAnthropic
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnablePassthrough

# Use any LangChain model
openai_llm = ChatOpenAI(model="gpt-4")
anthropic_llm = ChatAnthropic(model="claude-3-opus-20240229")

# Chains as nodes
research_chain = (
    ChatPromptTemplate.from_template("Research: {topic}")
    | openai_llm
    | StrOutputParser()
)

analysis_chain = (
    ChatPromptTemplate.from_template("Analyze: {research}")
    | anthropic_llm
    | StrOutputParser()
)

async def research_node(state: State) -> dict:
    result = await research_chain.ainvoke({"topic": state["topic"]})
    return {"research": result}

async def analysis_node(state: State) -> dict:
    result = await analysis_chain.ainvoke({"research": state["research"]})
    return {"analysis": result}
```

## Best Practices

### 1. State Design

```python
# Good: Minimal, well-typed state
class GoodState(TypedDict):
    messages: Annotated[list[BaseMessage], operator.add]
    current_step: str
    context: dict

# Avoid: Overly complex state
class AvoidState(TypedDict):
    everything: dict  # Too generic
    step1_result: str  # Step-specific
    step2_result: str  # Step-specific
    # ... many step-specific fields
```

### 2. Node Granularity

```python
# Good: Single responsibility nodes
async def search_node(state): ...
async def filter_node(state): ...
async def summarize_node(state): ...

# Avoid: God nodes
async def do_everything(state):
    # Search, filter, summarize all in one
    ...
```

### 3. Error Handling

```python
async def robust_node(state: State) -> dict:
    """Node with proper error handling"""
    try:
        result = await risky_operation(state)
        return {"result": result, "error": None}
    except RecoverableError as e:
        logger.warning(f"Recoverable error: {e}")
        return {"result": None, "error": str(e), "retry": True}
    except Exception as e:
        logger.error(f"Fatal error: {e}")
        return {"result": None, "error": str(e), "retry": False}
```

## Next Steps

1. **[Graph Architecture](./graph-architecture)** - Deep dive into graph design
2. **[State Machines](./state-machines)** - Complex state management
3. **[Memory & Persistence](./memory-persistence)** - Checkpointing and memory
4. **[Human-in-the-Loop](./human-in-loop)** - Interactive workflows
