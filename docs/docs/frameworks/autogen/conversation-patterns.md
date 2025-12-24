---
sidebar_position: 2
title: Conversation Patterns
description: Advanced conversation patterns in AutoGen
---

# Conversation Patterns

## Overview

AutoGen supports various conversation patterns for different multi-agent scenarios. This document covers patterns from simple two-agent chats to complex hierarchical conversations.

## Two-Agent Patterns

### Basic Ping-Pong

```python
import autogen

assistant = autogen.AssistantAgent(
    name="Assistant",
    system_message="You are a helpful assistant.",
    llm_config=llm_config
)

user = autogen.UserProxyAgent(
    name="User",
    human_input_mode="NEVER",
    max_consecutive_auto_reply=5
)

# Simple back-and-forth
await user.a_initiate_chat(
    assistant,
    message="What is machine learning?",
    max_turns=4
)
```

### Critic Pattern

```python
# Agent generates, critic reviews
generator = autogen.AssistantAgent(
    name="Generator",
    system_message="""You generate solutions to problems.
    When you receive criticism, improve your solution.""",
    llm_config=llm_config
)

critic = autogen.AssistantAgent(
    name="Critic",
    system_message="""You critically review solutions.
    Point out flaws, suggest improvements.
    If the solution is good, say 'APPROVED'.""",
    llm_config=llm_config
)

# Generator creates, critic reviews
await generator.a_initiate_chat(
    critic,
    message="I need to design a REST API for user management.",
    max_turns=6
)
```

### Teacher-Student Pattern

```python
teacher = autogen.AssistantAgent(
    name="Teacher",
    system_message="""You are a patient teacher.
    Explain concepts step by step.
    Ask questions to check understanding.
    Provide examples and exercises.""",
    llm_config=llm_config
)

student = autogen.AssistantAgent(
    name="Student",
    system_message="""You are a curious student learning programming.
    Ask clarifying questions.
    Attempt exercises given by the teacher.
    Express confusion when you don't understand.""",
    llm_config=llm_config
)

# Teaching session
await student.a_initiate_chat(
    teacher,
    message="Can you teach me about recursion?",
    max_turns=10
)
```

## Sequential Patterns

### Pipeline Pattern

```python
class PipelineManager:
    """Manages sequential agent pipeline"""

    def __init__(self, agents: list):
        self.agents = agents

    async def run(self, initial_message: str) -> str:
        current_output = initial_message

        for i, agent in enumerate(self.agents):
            # Create temporary receiver
            receiver = autogen.AssistantAgent(
                name=f"Receiver_{i}",
                system_message="Process and pass along.",
                llm_config=llm_config
            )

            # Run this stage
            await agent.a_initiate_chat(
                receiver,
                message=current_output,
                max_turns=2
            )

            # Get output for next stage
            current_output = agent.last_message()["content"]

        return current_output

# Define pipeline stages
researcher = autogen.AssistantAgent(
    name="Researcher",
    system_message="Research the topic and provide findings.",
    llm_config=llm_config
)

analyzer = autogen.AssistantAgent(
    name="Analyzer",
    system_message="Analyze the research findings.",
    llm_config=llm_config
)

writer = autogen.AssistantAgent(
    name="Writer",
    system_message="Write a report based on the analysis.",
    llm_config=llm_config
)

# Run pipeline
pipeline = PipelineManager([researcher, analyzer, writer])
result = await pipeline.run("Research AI trends in 2024")
```

### Chain of Thought

```python
# Sequential reasoning through multiple agents
planner = autogen.AssistantAgent(
    name="Planner",
    system_message="""Break down the problem into steps.
    Output a numbered list of steps to solve the problem.""",
    llm_config=llm_config
)

executor = autogen.AssistantAgent(
    name="Executor",
    system_message="""Execute each step from the plan.
    Show your work for each step.""",
    llm_config=llm_config
)

verifier = autogen.AssistantAgent(
    name="Verifier",
    system_message="""Verify the execution is correct.
    If there are errors, explain what went wrong.""",
    llm_config=llm_config
)

async def chain_of_thought(problem: str) -> str:
    # Step 1: Plan
    user = autogen.UserProxyAgent(name="User", human_input_mode="NEVER")
    await user.a_initiate_chat(planner, message=problem, max_turns=2)
    plan = planner.last_message()["content"]

    # Step 2: Execute
    await user.a_initiate_chat(executor, message=f"Execute this plan:\n{plan}", max_turns=2)
    execution = executor.last_message()["content"]

    # Step 3: Verify
    await user.a_initiate_chat(
        verifier,
        message=f"Verify this execution:\nPlan:{plan}\nExecution:{execution}",
        max_turns=2
    )

    return verifier.last_message()["content"]
```

## Broadcast Pattern

```python
class BroadcastManager:
    """Send message to multiple agents and collect responses"""

    def __init__(self, agents: list):
        self.agents = agents

    async def broadcast(self, message: str) -> dict[str, str]:
        """Send message to all agents and collect responses"""
        responses = {}

        async def get_response(agent):
            receiver = autogen.UserProxyAgent(
                name="Broadcaster",
                human_input_mode="NEVER",
                max_consecutive_auto_reply=1
            )
            await receiver.a_initiate_chat(agent, message=message, max_turns=2)
            return agent.name, agent.last_message()["content"]

        # Parallel execution
        tasks = [get_response(agent) for agent in self.agents]
        results = await asyncio.gather(*tasks)

        return dict(results)

# Create diverse perspectives
optimist = autogen.AssistantAgent(
    name="Optimist",
    system_message="You see the positive side of everything.",
    llm_config=llm_config
)

pessimist = autogen.AssistantAgent(
    name="Pessimist",
    system_message="You identify potential problems and risks.",
    llm_config=llm_config
)

realist = autogen.AssistantAgent(
    name="Realist",
    system_message="You provide balanced, practical perspectives.",
    llm_config=llm_config
)

# Get diverse opinions
broadcaster = BroadcastManager([optimist, pessimist, realist])
opinions = await broadcaster.broadcast(
    "Should we invest in AI research?"
)

for name, opinion in opinions.items():
    print(f"{name}: {opinion}")
```

## Nested Conversation Pattern

```python
class NestedConversationAgent(autogen.AssistantAgent):
    """Agent that can spawn nested conversations"""

    def __init__(self, name, nested_agents, **kwargs):
        super().__init__(name=name, **kwargs)
        self.nested_agents = nested_agents

    async def delegate_task(self, task: str, agent_name: str) -> str:
        """Delegate task to a nested agent"""
        if agent_name not in self.nested_agents:
            return f"Agent {agent_name} not found"

        agent = self.nested_agents[agent_name]
        executor = autogen.UserProxyAgent(
            name="Delegator",
            human_input_mode="NEVER"
        )

        await executor.a_initiate_chat(
            agent,
            message=task,
            max_turns=5
        )

        return agent.last_message()["content"]

# Create nested structure
code_agent = autogen.AssistantAgent(
    name="CodeAgent",
    system_message="You write code.",
    llm_config=llm_config
)

test_agent = autogen.AssistantAgent(
    name="TestAgent",
    system_message="You write tests.",
    llm_config=llm_config
)

# Manager with nested agents
manager = NestedConversationAgent(
    name="Manager",
    nested_agents={"coder": code_agent, "tester": test_agent},
    system_message="""You manage development tasks.
    Delegate to 'coder' for code tasks.
    Delegate to 'tester' for test tasks.""",
    llm_config=llm_config
)
```

## Debate Pattern

```python
class DebateManager:
    """Manages structured debate between agents"""

    def __init__(self, agents: list, moderator, max_rounds: int = 3):
        self.agents = agents
        self.moderator = moderator
        self.max_rounds = max_rounds
        self.debate_history = []

    async def conduct_debate(self, topic: str) -> dict:
        """Run a structured debate"""
        # Opening statements
        openings = {}
        for agent in self.agents:
            response = await self._get_response(
                agent,
                f"Give your opening statement on: {topic}"
            )
            openings[agent.name] = response
            self.debate_history.append({
                "round": "opening",
                "agent": agent.name,
                "content": response
            })

        # Debate rounds
        for round_num in range(self.max_rounds):
            for agent in self.agents:
                # Agent responds to others
                others_statements = [
                    f"{h['agent']}: {h['content']}"
                    for h in self.debate_history[-len(self.agents):]
                    if h['agent'] != agent.name
                ]

                response = await self._get_response(
                    agent,
                    f"Round {round_num + 1}. Respond to:\n" +
                    "\n".join(others_statements)
                )

                self.debate_history.append({
                    "round": round_num + 1,
                    "agent": agent.name,
                    "content": response
                })

        # Moderator summary
        summary = await self._get_response(
            self.moderator,
            f"Summarize this debate and declare any conclusions:\n" +
            "\n".join([f"{h['agent']}: {h['content']}" for h in self.debate_history])
        )

        return {
            "history": self.debate_history,
            "summary": summary
        }

    async def _get_response(self, agent, message: str) -> str:
        user = autogen.UserProxyAgent(name="Debate", human_input_mode="NEVER")
        await user.a_initiate_chat(agent, message=message, max_turns=2)
        return agent.last_message()["content"]

# Create debaters
pro_agent = autogen.AssistantAgent(
    name="ProSide",
    system_message="You argue in favor of the proposition.",
    llm_config=llm_config
)

con_agent = autogen.AssistantAgent(
    name="ConSide",
    system_message="You argue against the proposition.",
    llm_config=llm_config
)

moderator = autogen.AssistantAgent(
    name="Moderator",
    system_message="You are a neutral debate moderator.",
    llm_config=llm_config
)

# Run debate
debate = DebateManager([pro_agent, con_agent], moderator)
result = await debate.conduct_debate("AI will benefit humanity more than harm it")
```

## Conditional Routing Pattern

```python
class ConditionalRouter:
    """Route messages to different agents based on content"""

    def __init__(self, routes: dict[str, autogen.Agent], default_agent):
        self.routes = routes
        self.default = default_agent

    async def route(self, message: str) -> tuple[str, str]:
        """Route message to appropriate agent"""
        # Analyze message to determine route
        classifier = autogen.AssistantAgent(
            name="Classifier",
            system_message=f"""Classify the message into one of these categories:
            {list(self.routes.keys())}
            Respond with only the category name.""",
            llm_config=llm_config
        )

        user = autogen.UserProxyAgent(name="Router", human_input_mode="NEVER")
        await user.a_initiate_chat(classifier, message=message, max_turns=2)

        category = classifier.last_message()["content"].strip().lower()

        # Get appropriate agent
        agent = self.routes.get(category, self.default)

        # Process with selected agent
        await user.a_initiate_chat(agent, message=message, max_turns=3)

        return agent.name, agent.last_message()["content"]

# Define specialized agents
code_agent = autogen.AssistantAgent(
    name="CodeHelper",
    system_message="You help with coding questions.",
    llm_config=llm_config
)

math_agent = autogen.AssistantAgent(
    name="MathHelper",
    system_message="You help with math problems.",
    llm_config=llm_config
)

general_agent = autogen.AssistantAgent(
    name="GeneralHelper",
    system_message="You help with general questions.",
    llm_config=llm_config
)

# Create router
router = ConditionalRouter(
    routes={
        "coding": code_agent,
        "math": math_agent,
    },
    default_agent=general_agent
)

# Route messages
agent_used, response = await router.route("How do I write a for loop in Python?")
print(f"Routed to {agent_used}: {response}")
```

## State Machine Pattern

```python
from enum import Enum

class ConversationState(Enum):
    GREETING = "greeting"
    GATHERING_INFO = "gathering_info"
    PROCESSING = "processing"
    CONFIRMATION = "confirmation"
    COMPLETE = "complete"

class StatefulConversation:
    """Conversation with explicit state management"""

    def __init__(self):
        self.state = ConversationState.GREETING
        self.context = {}
        self.agents = self._create_agents()

    def _create_agents(self):
        return {
            ConversationState.GREETING: autogen.AssistantAgent(
                name="Greeter",
                system_message="Greet the user and ask how you can help.",
                llm_config=llm_config
            ),
            ConversationState.GATHERING_INFO: autogen.AssistantAgent(
                name="InfoGatherer",
                system_message="Ask clarifying questions to gather requirements.",
                llm_config=llm_config
            ),
            ConversationState.PROCESSING: autogen.AssistantAgent(
                name="Processor",
                system_message="Process the gathered information.",
                llm_config=llm_config
            ),
            ConversationState.CONFIRMATION: autogen.AssistantAgent(
                name="Confirmer",
                system_message="Confirm the results with the user.",
                llm_config=llm_config
            ),
        }

    async def process_message(self, message: str) -> str:
        """Process message based on current state"""
        agent = self.agents[self.state]

        user = autogen.UserProxyAgent(name="User", human_input_mode="NEVER")
        await user.a_initiate_chat(
            agent,
            message=f"State: {self.state.value}\nContext: {self.context}\nMessage: {message}",
            max_turns=2
        )

        response = agent.last_message()["content"]

        # Determine state transition
        self._transition(response)

        return response

    def _transition(self, response: str):
        """Determine next state based on response"""
        if self.state == ConversationState.GREETING:
            self.state = ConversationState.GATHERING_INFO
        elif self.state == ConversationState.GATHERING_INFO:
            if "have enough information" in response.lower():
                self.state = ConversationState.PROCESSING
        elif self.state == ConversationState.PROCESSING:
            self.state = ConversationState.CONFIRMATION
        elif self.state == ConversationState.CONFIRMATION:
            if "confirmed" in response.lower():
                self.state = ConversationState.COMPLETE
```

## Summary

| Pattern | Use Case | Complexity |
|---------|----------|------------|
| Ping-Pong | Simple Q&A | Low |
| Critic | Quality improvement | Low |
| Pipeline | Sequential processing | Medium |
| Broadcast | Parallel opinions | Medium |
| Nested | Subtask delegation | Medium |
| Debate | Exploring perspectives | High |
| Router | Dynamic agent selection | Medium |
| State Machine | Complex workflows | High |
