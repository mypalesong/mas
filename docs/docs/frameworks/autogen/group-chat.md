---
sidebar_position: 3
title: Group Chat
description: Multi-agent group conversations in AutoGen
---

# Group Chat

## Overview

AutoGen's GroupChat enables multiple agents to participate in collaborative conversations. The GroupChatManager coordinates speaker selection and message routing.

## Basic Group Chat

```python
import autogen

# Create specialized agents
researcher = autogen.AssistantAgent(
    name="Researcher",
    system_message="""You are a research specialist.
    Gather information, cite sources, and verify facts.
    When research is complete, summarize findings.""",
    llm_config=llm_config
)

analyst = autogen.AssistantAgent(
    name="Analyst",
    system_message="""You are a data analyst.
    Analyze information, identify patterns, and draw conclusions.
    Present analysis in a structured format.""",
    llm_config=llm_config
)

writer = autogen.AssistantAgent(
    name="Writer",
    system_message="""You are a technical writer.
    Create clear, well-structured documentation.
    Synthesize information from others into cohesive content.""",
    llm_config=llm_config
)

user_proxy = autogen.UserProxyAgent(
    name="User",
    human_input_mode="NEVER",
    code_execution_config=False,
    is_termination_msg=lambda x: x.get("content", "").endswith("TERMINATE")
)

# Create group chat
group_chat = autogen.GroupChat(
    agents=[user_proxy, researcher, analyst, writer],
    messages=[],
    max_round=20
)

# Create manager to coordinate
manager = autogen.GroupChatManager(
    groupchat=group_chat,
    llm_config=llm_config
)

# Start group conversation
await user_proxy.a_initiate_chat(
    manager,
    message="Research AI agent frameworks and create a comparison report."
)
```

## Speaker Selection Methods

### Auto Selection (LLM-based)

```python
group_chat = autogen.GroupChat(
    agents=[agent1, agent2, agent3],
    messages=[],
    max_round=15,
    speaker_selection_method="auto"  # LLM decides next speaker
)
```

### Round Robin

```python
group_chat = autogen.GroupChat(
    agents=[agent1, agent2, agent3],
    messages=[],
    max_round=15,
    speaker_selection_method="round_robin"  # Cycle through agents
)
```

### Random Selection

```python
group_chat = autogen.GroupChat(
    agents=[agent1, agent2, agent3],
    messages=[],
    max_round=15,
    speaker_selection_method="random"  # Random agent each turn
)
```

### Manual Selection

```python
group_chat = autogen.GroupChat(
    agents=[user_proxy, agent1, agent2],
    messages=[],
    max_round=15,
    speaker_selection_method="manual"  # User selects next speaker
)
```

### Custom Selection Function

```python
from typing import List, Optional

def custom_speaker_selector(
    last_speaker: autogen.Agent,
    groupchat: autogen.GroupChat
) -> Optional[autogen.Agent]:
    """Custom logic for selecting next speaker"""
    messages = groupchat.messages

    # If no messages yet, start with researcher
    if not messages:
        return next(a for a in groupchat.agents if a.name == "Researcher")

    last_message = messages[-1]["content"].lower()

    # Route based on content
    if "research" in last_message or "find" in last_message:
        return next(a for a in groupchat.agents if a.name == "Researcher")
    elif "analyze" in last_message or "data" in last_message:
        return next(a for a in groupchat.agents if a.name == "Analyst")
    elif "write" in last_message or "document" in last_message:
        return next(a for a in groupchat.agents if a.name == "Writer")

    # Default: let LLM decide
    return None  # Falls back to auto selection

group_chat = autogen.GroupChat(
    agents=[user_proxy, researcher, analyst, writer],
    messages=[],
    max_round=20,
    speaker_selection_method=custom_speaker_selector
)
```

### State-Based Selection

```python
class StatefulGroupChat:
    """Group chat with state-based speaker selection"""

    def __init__(self, agents, llm_config):
        self.state = "research"
        self.agents_by_role = {a.name.lower(): a for a in agents}

        def state_based_selector(last_speaker, groupchat):
            if self.state == "research":
                return self.agents_by_role.get("researcher")
            elif self.state == "analysis":
                return self.agents_by_role.get("analyst")
            elif self.state == "writing":
                return self.agents_by_role.get("writer")
            return None

        self.group_chat = autogen.GroupChat(
            agents=agents,
            messages=[],
            max_round=30,
            speaker_selection_method=state_based_selector
        )

        self.manager = autogen.GroupChatManager(
            groupchat=self.group_chat,
            llm_config=llm_config
        )

    def transition_state(self, new_state: str):
        """Transition to new state"""
        self.state = new_state

    async def run(self, initial_message: str):
        # Register state transitions based on keywords
        def check_transitions(message: dict):
            content = message.get("content", "").lower()
            if "research complete" in content:
                self.transition_state("analysis")
            elif "analysis complete" in content:
                self.transition_state("writing")

        # Hook into message handling
        original_receive = self.manager.receive
        async def monitored_receive(*args, **kwargs):
            result = await original_receive(*args, **kwargs)
            check_transitions(self.group_chat.messages[-1])
            return result

        self.manager.receive = monitored_receive

        user = autogen.UserProxyAgent(name="User", human_input_mode="NEVER")
        return await user.a_initiate_chat(self.manager, message=initial_message)
```

## Allowed Transitions

```python
# Control which agents can speak after which
group_chat = autogen.GroupChat(
    agents=[user_proxy, researcher, analyst, writer],
    messages=[],
    max_round=20,
    allowed_or_disallowed_speaker_transitions={
        user_proxy: [researcher, analyst, writer],
        researcher: [analyst, user_proxy],
        analyst: [writer, researcher],
        writer: [user_proxy]
    },
    speaker_transitions_type="allowed"  # or "disallowed"
)

"""
This creates the following transition graph:

User ──► Researcher
  │         │
  │         ▼
  ├──► Analyst ──► Writer
  │      │           │
  │      ▼           │
  └── Researcher     │
                     │
      ◄──────────────┘
"""
```

## Agent Descriptions

```python
# Descriptions help with auto speaker selection
researcher = autogen.AssistantAgent(
    name="Researcher",
    description="Expert at finding and gathering information from various sources.",
    system_message="You are a research specialist...",
    llm_config=llm_config
)

analyst = autogen.AssistantAgent(
    name="Analyst",
    description="Skilled at analyzing data and identifying patterns.",
    system_message="You are a data analyst...",
    llm_config=llm_config
)

writer = autogen.AssistantAgent(
    name="Writer",
    description="Creates clear, well-organized documentation and reports.",
    system_message="You are a technical writer...",
    llm_config=llm_config
)

# Descriptions are used for auto speaker selection
group_chat = autogen.GroupChat(
    agents=[user_proxy, researcher, analyst, writer],
    messages=[],
    max_round=20,
    speaker_selection_method="auto"
)
```

## Hierarchical Group Chat

```python
class HierarchicalGroupChat:
    """Multi-level group chat with sub-teams"""

    def __init__(self, llm_config):
        self.llm_config = llm_config
        self.teams = self._create_teams()

    def _create_teams(self):
        # Research team
        research_lead = autogen.AssistantAgent(
            name="ResearchLead",
            system_message="You lead the research team.",
            llm_config=self.llm_config
        )
        researcher1 = autogen.AssistantAgent(
            name="Researcher1",
            system_message="You research technical topics.",
            llm_config=self.llm_config
        )
        researcher2 = autogen.AssistantAgent(
            name="Researcher2",
            system_message="You research market trends.",
            llm_config=self.llm_config
        )

        research_team = autogen.GroupChat(
            agents=[research_lead, researcher1, researcher2],
            messages=[],
            max_round=10
        )

        # Development team
        dev_lead = autogen.AssistantAgent(
            name="DevLead",
            system_message="You lead the development team.",
            llm_config=self.llm_config
        )
        developer = autogen.AssistantAgent(
            name="Developer",
            system_message="You write code.",
            llm_config=self.llm_config
        )
        tester = autogen.AssistantAgent(
            name="Tester",
            system_message="You test code.",
            llm_config=self.llm_config
        )

        dev_team = autogen.GroupChat(
            agents=[dev_lead, developer, tester],
            messages=[],
            max_round=10
        )

        return {
            "research": (research_team, research_lead),
            "development": (dev_team, dev_lead)
        }

    async def delegate_to_team(
        self,
        team_name: str,
        task: str
    ) -> str:
        """Delegate task to a sub-team"""
        group_chat, lead = self.teams[team_name]

        manager = autogen.GroupChatManager(
            groupchat=group_chat,
            llm_config=self.llm_config
        )

        user = autogen.UserProxyAgent(name="PM", human_input_mode="NEVER")
        await user.a_initiate_chat(manager, message=task)

        # Get summary from lead
        return lead.last_message()["content"]

    async def run_project(self, project_description: str):
        """Run project using hierarchical teams"""
        # PM delegates to research
        research_result = await self.delegate_to_team(
            "research",
            f"Research for: {project_description}"
        )

        # PM delegates to development
        dev_result = await self.delegate_to_team(
            "development",
            f"Develop based on research:\n{research_result}"
        )

        return {
            "research": research_result,
            "development": dev_result
        }
```

## Message Filtering

```python
class FilteredGroupChat(autogen.GroupChat):
    """Group chat with message filtering"""

    def __init__(self, *args, message_filter=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.message_filter = message_filter or (lambda m: True)

    def append(self, message: dict, speaker: autogen.Agent):
        """Override append to filter messages"""
        if self.message_filter(message):
            super().append(message, speaker)
        else:
            # Log filtered message
            print(f"Filtered message from {speaker.name}")

# Usage
def filter_short_messages(message: dict) -> bool:
    """Filter out very short messages"""
    content = message.get("content", "")
    return len(content) > 10

group_chat = FilteredGroupChat(
    agents=[agent1, agent2, agent3],
    messages=[],
    max_round=20,
    message_filter=filter_short_messages
)
```

## Concurrent Group Chats

```python
import asyncio

async def run_parallel_teams(task: str):
    """Run multiple group chats in parallel"""

    # Team 1: Technical analysis
    tech_team = create_tech_team()
    tech_manager = autogen.GroupChatManager(
        groupchat=tech_team,
        llm_config=llm_config
    )

    # Team 2: Business analysis
    biz_team = create_business_team()
    biz_manager = autogen.GroupChatManager(
        groupchat=biz_team,
        llm_config=llm_config
    )

    # Team 3: Risk analysis
    risk_team = create_risk_team()
    risk_manager = autogen.GroupChatManager(
        groupchat=risk_team,
        llm_config=llm_config
    )

    # Run all teams in parallel
    user = autogen.UserProxyAgent(name="Coordinator", human_input_mode="NEVER")

    results = await asyncio.gather(
        user.a_initiate_chat(tech_manager, message=f"Tech analysis: {task}"),
        user.a_initiate_chat(biz_manager, message=f"Business analysis: {task}"),
        user.a_initiate_chat(risk_manager, message=f"Risk analysis: {task}")
    )

    return {
        "technical": tech_team.messages,
        "business": biz_team.messages,
        "risk": risk_team.messages
    }
```

## Monitoring Group Chat

```python
class MonitoredGroupChat:
    """Group chat with monitoring and logging"""

    def __init__(self, agents, llm_config):
        self.metrics = {
            "messages_per_agent": {},
            "total_tokens": 0,
            "round_times": [],
            "speaker_sequence": []
        }

        self.group_chat = autogen.GroupChat(
            agents=agents,
            messages=[],
            max_round=20
        )

        # Wrap agents for monitoring
        for agent in agents:
            original_receive = agent.receive
            agent.receive = self._wrap_receive(agent, original_receive)

        self.manager = autogen.GroupChatManager(
            groupchat=self.group_chat,
            llm_config=llm_config
        )

    def _wrap_receive(self, agent, original_receive):
        async def monitored_receive(*args, **kwargs):
            start_time = time.time()
            result = await original_receive(*args, **kwargs)
            elapsed = time.time() - start_time

            # Update metrics
            self.metrics["speaker_sequence"].append(agent.name)
            self.metrics["messages_per_agent"][agent.name] = \
                self.metrics["messages_per_agent"].get(agent.name, 0) + 1
            self.metrics["round_times"].append(elapsed)

            return result
        return monitored_receive

    def get_metrics(self) -> dict:
        return {
            **self.metrics,
            "total_messages": sum(self.metrics["messages_per_agent"].values()),
            "avg_round_time": sum(self.metrics["round_times"]) / len(self.metrics["round_times"]) if self.metrics["round_times"] else 0
        }
```

## Summary

| Feature | Description | Use Case |
|---------|-------------|----------|
| Auto Selection | LLM picks next speaker | Dynamic conversations |
| Round Robin | Fixed rotation | Structured discussions |
| Custom Selection | Your logic | Complex workflows |
| Allowed Transitions | Constrained flow | Process enforcement |
| Hierarchical | Team delegation | Large projects |
| Concurrent | Parallel teams | Multi-track analysis |
