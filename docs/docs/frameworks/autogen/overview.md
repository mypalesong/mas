---
sidebar_position: 1
title: AutoGen Overview
description: Introduction to Microsoft AutoGen for multi-agent conversations
---

# AutoGen Overview

## Introduction

AutoGen is Microsoft's framework for building multi-agent conversational AI systems. It excels at enabling natural collaboration between multiple AI agents and humans, with built-in support for code execution and teachability.

## Core Concepts

### Agent Types

```python
from autogen import (
    AssistantAgent,
    UserProxyAgent,
    ConversableAgent
)

# AssistantAgent: LLM-powered agent
assistant = AssistantAgent(
    name="Assistant",
    system_message="You are a helpful AI assistant.",
    llm_config={
        "model": "gpt-4",
        "api_key": os.environ["OPENAI_API_KEY"]
    }
)

# UserProxyAgent: Represents human or executes code
user_proxy = UserProxyAgent(
    name="User",
    human_input_mode="NEVER",  # NEVER, ALWAYS, TERMINATE
    code_execution_config={
        "work_dir": "workspace",
        "use_docker": True
    }
)

# ConversableAgent: Base class for custom agents
class CustomAgent(ConversableAgent):
    def __init__(self, name, **kwargs):
        super().__init__(name=name, **kwargs)

    async def a_receive(self, message, sender, request_reply=True):
        # Custom message handling
        processed = self.preprocess(message)
        return await super().a_receive(processed, sender, request_reply)
```

### LLM Configuration

```python
# Single model config
llm_config = {
    "model": "gpt-4",
    "api_key": os.environ["OPENAI_API_KEY"],
    "temperature": 0.7,
    "max_tokens": 2000
}

# Multiple models with fallback
llm_config_with_fallback = {
    "config_list": [
        {
            "model": "gpt-4",
            "api_key": os.environ["OPENAI_API_KEY"]
        },
        {
            "model": "gpt-3.5-turbo",
            "api_key": os.environ["OPENAI_API_KEY"]
        }
    ],
    "temperature": 0.7
}

# Azure OpenAI
azure_config = {
    "config_list": [
        {
            "model": "gpt-4",
            "api_type": "azure",
            "api_key": os.environ["AZURE_OPENAI_KEY"],
            "base_url": "https://your-resource.openai.azure.com/",
            "api_version": "2024-02-15-preview"
        }
    ]
}

# Local models (Ollama, vLLM, etc.)
local_config = {
    "config_list": [
        {
            "model": "llama2",
            "base_url": "http://localhost:11434/v1",
            "api_key": "ollama"  # Placeholder
        }
    ]
}
```

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          AutoGen Architecture                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      Conversation Layer                              │   │
│  │                                                                      │   │
│  │   ┌─────────────┐    Messages    ┌─────────────┐                   │   │
│  │   │  Agent A    │◄──────────────►│  Agent B    │                   │   │
│  │   │             │                │             │                   │   │
│  │   │ ┌─────────┐ │                │ ┌─────────┐ │                   │   │
│  │   │ │   LLM   │ │                │ │   LLM   │ │                   │   │
│  │   │ └─────────┘ │                │ └─────────┘ │                   │   │
│  │   └─────────────┘                └─────────────┘                   │   │
│  │                                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    │                                        │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      Execution Layer                                 │   │
│  │                                                                      │   │
│  │   ┌─────────────────┐    ┌─────────────────┐                        │   │
│  │   │ Code Execution  │    │  Tool Calling   │                        │   │
│  │   │                 │    │                 │                        │   │
│  │   │ ┌─────────────┐ │    │ ┌─────────────┐ │                        │   │
│  │   │ │   Docker    │ │    │ │  Functions  │ │                        │   │
│  │   │ │  Sandbox    │ │    │ │             │ │                        │   │
│  │   │ └─────────────┘ │    │ └─────────────┘ │                        │   │
│  │   └─────────────────┘    └─────────────────┘                        │   │
│  │                                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                    │                                        │
│                                    ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      Group Chat Manager                              │   │
│  │                                                                      │   │
│  │   ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐       │   │
│  │   │  Agent 1  │  │  Agent 2  │  │  Agent 3  │  │  Agent N  │       │   │
│  │   └───────────┘  └───────────┘  └───────────┘  └───────────┘       │   │
│  │                                                                      │   │
│  │   Speaker Selection: round_robin | auto | manual | custom           │   │
│  │                                                                      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Basic Usage

### Two-Agent Conversation

```python
import autogen

# Create agents
assistant = autogen.AssistantAgent(
    name="Coder",
    system_message="""You are a helpful coding assistant.
    When you write code, include docstrings and type hints.""",
    llm_config=llm_config
)

user_proxy = autogen.UserProxyAgent(
    name="User",
    human_input_mode="NEVER",
    max_consecutive_auto_reply=10,
    is_termination_msg=lambda x: x.get("content", "").rstrip().endswith("TERMINATE"),
    code_execution_config={
        "work_dir": "workspace",
        "use_docker": True
    }
)

# Start conversation
await user_proxy.a_initiate_chat(
    assistant,
    message="Write a Python function that calculates fibonacci numbers."
)
```

### Multi-Agent Group Chat

```python
import autogen

# Define specialized agents
researcher = autogen.AssistantAgent(
    name="Researcher",
    system_message="""You are a research specialist.
    Your job is to gather and synthesize information.""",
    llm_config=llm_config
)

analyst = autogen.AssistantAgent(
    name="Analyst",
    system_message="""You are a data analyst.
    Your job is to analyze data and provide insights.""",
    llm_config=llm_config
)

writer = autogen.AssistantAgent(
    name="Writer",
    system_message="""You are a technical writer.
    Your job is to create clear documentation.""",
    llm_config=llm_config
)

user_proxy = autogen.UserProxyAgent(
    name="Admin",
    human_input_mode="NEVER",
    code_execution_config=False
)

# Create group chat
group_chat = autogen.GroupChat(
    agents=[user_proxy, researcher, analyst, writer],
    messages=[],
    max_round=15,
    speaker_selection_method="auto"  # LLM decides who speaks next
)

manager = autogen.GroupChatManager(
    groupchat=group_chat,
    llm_config=llm_config
)

# Start group conversation
await user_proxy.a_initiate_chat(
    manager,
    message="Research the latest trends in AI agents and create a report."
)
```

## Key Features

### Function Calling

```python
from typing import Annotated

# Define functions for agents to use
def search_web(query: Annotated[str, "The search query"]) -> str:
    """Search the web for information."""
    # Implementation
    return f"Search results for: {query}"

def calculate(
    expression: Annotated[str, "Mathematical expression"]
) -> str:
    """Calculate a mathematical expression."""
    return str(eval(expression))

def get_weather(
    city: Annotated[str, "City name"]
) -> str:
    """Get weather for a city."""
    # Implementation
    return f"Weather in {city}: Sunny, 72°F"

# Register functions with assistant
assistant = autogen.AssistantAgent(
    name="Assistant",
    llm_config={
        **llm_config,
        "functions": [
            {
                "name": "search_web",
                "description": "Search the web for information",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {
                            "type": "string",
                            "description": "The search query"
                        }
                    },
                    "required": ["query"]
                }
            }
        ]
    }
)

# Register function execution
user_proxy.register_function(
    function_map={
        "search_web": search_web,
        "calculate": calculate,
        "get_weather": get_weather
    }
)

# Alternative: Use decorators (AutoGen 0.2+)
@user_proxy.register_for_execution()
@assistant.register_for_llm(description="Search the web")
def search_web(query: str) -> str:
    return f"Results for: {query}"
```

### Nested Chats

```python
# Create nested chat for subtasks
async def research_subtask(message: str) -> str:
    """Execute a research subtask in a nested conversation"""
    researcher = autogen.AssistantAgent(
        name="SubResearcher",
        llm_config=llm_config
    )

    executor = autogen.UserProxyAgent(
        name="SubExecutor",
        human_input_mode="NEVER",
        code_execution_config=False
    )

    await executor.a_initiate_chat(
        researcher,
        message=message,
        max_turns=3
    )

    # Return last message as result
    return researcher.last_message()["content"]

# Main agent can trigger nested chats
class OrchestratorAgent(autogen.AssistantAgent):
    async def process_task(self, task: str):
        if "research" in task.lower():
            result = await research_subtask(task)
            return f"Research completed: {result}"
        return await self.generate_reply([{"content": task}])
```

### Teachability

```python
from autogen.agentchat.contrib.capabilities.teachability import Teachability

# Create teachable agent
teachable_agent = autogen.AssistantAgent(
    name="TeachableAssistant",
    llm_config=llm_config
)

# Add teachability capability
teachability = Teachability(
    verbosity=1,
    reset_db=False,
    path_to_db_dir="./teachability_db",
    recall_threshold=1.5  # Lower = more memories recalled
)
teachability.add_to_agent(teachable_agent)

# Agent can now learn from conversations
user_proxy = autogen.UserProxyAgent(
    name="User",
    human_input_mode="ALWAYS"
)

# Teaching interaction
await user_proxy.a_initiate_chat(
    teachable_agent,
    message="Remember that my preferred programming language is Python."
)

# Later conversation - agent remembers
await user_proxy.a_initiate_chat(
    teachable_agent,
    message="Write a function to sort a list."
)
# Agent will use Python based on learned preference
```

## Async Support

```python
import asyncio

async def run_agents():
    # Async conversation
    chat_result = await user_proxy.a_initiate_chat(
        assistant,
        message="Hello!",
        max_turns=5
    )

    # Access results
    print(f"Messages: {len(chat_result.chat_history)}")
    print(f"Cost: {chat_result.cost}")

    return chat_result

# Run multiple conversations in parallel
async def parallel_chats():
    tasks = [
        agent1.a_initiate_chat(agent2, message="Task 1"),
        agent3.a_initiate_chat(agent4, message="Task 2"),
        agent5.a_initiate_chat(agent6, message="Task 3"),
    ]

    results = await asyncio.gather(*tasks)
    return results

# Execute
asyncio.run(run_agents())
```

## Integration Points

```python
# Integration with LangChain tools
from langchain.tools import DuckDuckGoSearchRun

search = DuckDuckGoSearchRun()

@user_proxy.register_for_execution()
@assistant.register_for_llm(description="Search the internet")
def langchain_search(query: str) -> str:
    return search.run(query)

# Integration with custom APIs
import httpx

@user_proxy.register_for_execution()
@assistant.register_for_llm(description="Call external API")
async def call_api(endpoint: str, method: str = "GET") -> str:
    async with httpx.AsyncClient() as client:
        response = await client.request(method, endpoint)
        return response.text
```

## Best Practices

### 1. Clear System Messages

```python
# Good: Specific, focused role
assistant = AssistantAgent(
    name="CodeReviewer",
    system_message="""You are a code review specialist.
    Your responsibilities:
    1. Review code for bugs and issues
    2. Suggest improvements
    3. Check for security vulnerabilities
    4. Ensure code follows best practices

    Format your reviews as:
    - Issues: [list issues]
    - Suggestions: [list suggestions]
    - Overall: [summary]"""
)

# Avoid: Vague, unfocused
assistant = AssistantAgent(
    name="Helper",
    system_message="You are helpful."  # Too vague
)
```

### 2. Proper Termination

```python
# Define clear termination conditions
user_proxy = UserProxyAgent(
    name="User",
    is_termination_msg=lambda x: any([
        x.get("content", "").rstrip().endswith("TERMINATE"),
        x.get("content", "").rstrip().endswith("TASK_COMPLETE"),
        "error: fatal" in x.get("content", "").lower()
    ]),
    max_consecutive_auto_reply=10
)
```

### 3. Error Handling

```python
try:
    result = await user_proxy.a_initiate_chat(
        assistant,
        message=task,
        max_turns=10
    )
except autogen.AgentException as e:
    logger.error(f"Agent error: {e}")
    # Fallback handling
except Exception as e:
    logger.error(f"Unexpected error: {e}")
    raise
```

## Next Steps

1. **[Conversation Patterns](./conversation-patterns)** - Advanced conversation flows
2. **[Group Chat](./group-chat)** - Multi-agent coordination
3. **[Code Execution](./code-execution)** - Safe code execution
4. **[Custom Agents](./custom-agents)** - Building specialized agents
