---
sidebar_position: 5
title: Custom Agents
description: Building specialized agents in AutoGen
---

# Custom Agents

## Overview

AutoGen's flexible architecture allows you to create custom agents tailored to specific use cases. This document covers patterns for building specialized agents.

## Base Classes

### ConversableAgent

```python
from autogen import ConversableAgent
from typing import Optional, Union, Dict, Any

class CustomAgent(ConversableAgent):
    """Custom agent with specialized behavior"""

    def __init__(
        self,
        name: str,
        custom_config: dict = None,
        **kwargs
    ):
        super().__init__(name=name, **kwargs)
        self.custom_config = custom_config or {}
        self.state = {}

    async def a_receive(
        self,
        message: Union[Dict, str],
        sender: "ConversableAgent",
        request_reply: bool = True
    ) -> None:
        """Override to add custom message handling"""
        # Pre-processing
        processed_message = await self._preprocess(message)

        # Log interaction
        self._log_interaction(processed_message, sender)

        # Call parent
        await super().a_receive(processed_message, sender, request_reply)

        # Post-processing
        await self._postprocess()

    async def _preprocess(self, message: Union[Dict, str]) -> Dict:
        """Preprocess incoming message"""
        if isinstance(message, str):
            message = {"content": message, "role": "user"}

        # Add metadata
        message["timestamp"] = datetime.utcnow().isoformat()
        message["processed_by"] = self.name

        return message

    async def _postprocess(self):
        """Post-process after generating reply"""
        # Update state, emit events, etc.
        self.state["last_activity"] = datetime.utcnow().isoformat()

    def _log_interaction(self, message: Dict, sender: "ConversableAgent"):
        """Log interaction for debugging"""
        logger.info(f"{sender.name} -> {self.name}: {message.get('content', '')[:50]}...")
```

### Reply Function Registration

```python
class ToolEnabledAgent(ConversableAgent):
    """Agent with registered tools as reply functions"""

    def __init__(self, name: str, tools: list, **kwargs):
        super().__init__(name=name, **kwargs)
        self.tools = {tool.__name__: tool for tool in tools}
        self._register_tools()

    def _register_tools(self):
        """Register tools as reply functions"""
        for tool_name, tool_func in self.tools.items():
            self.register_reply(
                trigger=lambda msg: tool_name in msg.get("content", ""),
                reply_func=self._create_tool_handler(tool_func),
                position=0  # High priority
            )

    def _create_tool_handler(self, tool_func):
        """Create handler for a specific tool"""
        async def handler(
            recipient,
            messages,
            sender,
            config
        ):
            # Extract tool call from message
            last_message = messages[-1]["content"]

            try:
                # Parse arguments (simplified)
                import re
                match = re.search(r'(\w+)\((.*?)\)', last_message)
                if match:
                    args = match.group(2).split(',')
                    result = await tool_func(*args)
                    return True, f"Tool result: {result}"
            except Exception as e:
                return True, f"Tool error: {e}"

            return False, None

        return handler
```

## Specialized Agent Types

### RAG-Enabled Agent

```python
from langchain_openai import OpenAIEmbeddings
from langchain_community.vectorstores import Chroma

class RAGAgent(ConversableAgent):
    """Agent with retrieval-augmented generation"""

    def __init__(
        self,
        name: str,
        vector_store_path: str,
        llm_config: dict,
        top_k: int = 5,
        **kwargs
    ):
        super().__init__(name=name, llm_config=llm_config, **kwargs)
        self.embeddings = OpenAIEmbeddings()
        self.vector_store = Chroma(
            persist_directory=vector_store_path,
            embedding_function=self.embeddings
        )
        self.top_k = top_k

    async def a_generate_reply(
        self,
        messages: list = None,
        sender: "ConversableAgent" = None,
        **kwargs
    ):
        """Generate reply with RAG context"""
        if not messages:
            return None

        query = messages[-1].get("content", "")

        # Retrieve relevant documents
        docs = self.vector_store.similarity_search(query, k=self.top_k)
        context = "\n\n".join([doc.page_content for doc in docs])

        # Augment the message with context
        augmented_messages = messages.copy()
        augmented_messages[-1] = {
            **augmented_messages[-1],
            "content": f"""Context from knowledge base:
{context}

User query: {query}

Please answer based on the provided context."""
        }

        # Generate with augmented context
        return await super().a_generate_reply(
            messages=augmented_messages,
            sender=sender,
            **kwargs
        )

    def add_documents(self, documents: list[str]):
        """Add documents to the vector store"""
        self.vector_store.add_texts(documents)
```

### Stateful Agent

```python
from dataclasses import dataclass, field
from typing import List

@dataclass
class AgentMemory:
    """Agent memory structure"""
    short_term: List[dict] = field(default_factory=list)
    long_term: dict = field(default_factory=dict)
    working: dict = field(default_factory=dict)

class StatefulAgent(ConversableAgent):
    """Agent with persistent state and memory"""

    def __init__(
        self,
        name: str,
        memory_path: str = None,
        **kwargs
    ):
        super().__init__(name=name, **kwargs)
        self.memory = AgentMemory()
        self.memory_path = memory_path

        if memory_path and os.path.exists(memory_path):
            self._load_memory()

    async def a_receive(self, message, sender, request_reply=True):
        """Process message and update memory"""
        # Add to short-term memory
        self.memory.short_term.append({
            "from": sender.name,
            "content": message,
            "timestamp": datetime.utcnow().isoformat()
        })

        # Trim short-term memory
        if len(self.memory.short_term) > 100:
            # Summarize and move to long-term
            await self._consolidate_memory()

        await super().a_receive(message, sender, request_reply)

    async def _consolidate_memory(self):
        """Consolidate short-term to long-term memory"""
        old_memories = self.memory.short_term[:-50]
        self.memory.short_term = self.memory.short_term[-50:]

        # Summarize old memories
        summary = await self._summarize(old_memories)
        key = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
        self.memory.long_term[key] = summary

        self._save_memory()

    async def _summarize(self, memories: list) -> str:
        """Summarize memories using LLM"""
        content = "\n".join([m["content"] for m in memories])
        # Use LLM to summarize
        response = await self.generate_reply([{
            "role": "user",
            "content": f"Summarize these interactions:\n{content}"
        }])
        return response

    def _save_memory(self):
        if self.memory_path:
            with open(self.memory_path, 'w') as f:
                json.dump({
                    "short_term": self.memory.short_term,
                    "long_term": self.memory.long_term,
                    "working": self.memory.working
                }, f)

    def _load_memory(self):
        with open(self.memory_path, 'r') as f:
            data = json.load(f)
            self.memory = AgentMemory(**data)
```

### Multi-Modal Agent

```python
import base64
from PIL import Image
import io

class MultiModalAgent(ConversableAgent):
    """Agent that handles text and images"""

    def __init__(
        self,
        name: str,
        vision_model: str = "gpt-4-vision-preview",
        **kwargs
    ):
        super().__init__(name=name, **kwargs)
        self.vision_model = vision_model

    async def process_image(self, image_path: str) -> str:
        """Process image and return description"""
        with open(image_path, "rb") as f:
            image_data = base64.b64encode(f.read()).decode()

        response = await self.llm_client.chat.completions.create(
            model=self.vision_model,
            messages=[{
                "role": "user",
                "content": [
                    {"type": "text", "text": "Describe this image in detail."},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{image_data}"
                        }
                    }
                ]
            }]
        )

        return response.choices[0].message.content

    async def a_receive(self, message, sender, request_reply=True):
        """Handle messages with images"""
        content = message.get("content", "")

        # Check for image references
        if "[IMAGE:" in content:
            import re
            image_refs = re.findall(r'\[IMAGE:(.*?)\]', content)

            for image_path in image_refs:
                description = await self.process_image(image_path)
                content = content.replace(
                    f"[IMAGE:{image_path}]",
                    f"[Image description: {description}]"
                )

            message = {**message, "content": content}

        await super().a_receive(message, sender, request_reply)
```

### Supervisor Agent

```python
class SupervisorAgent(ConversableAgent):
    """Agent that supervises and delegates to worker agents"""

    def __init__(
        self,
        name: str,
        workers: dict[str, ConversableAgent],
        **kwargs
    ):
        super().__init__(name=name, **kwargs)
        self.workers = workers
        self.task_queue = []
        self.results = {}

    async def delegate_task(
        self,
        task: str,
        worker_name: str
    ) -> str:
        """Delegate task to specific worker"""
        if worker_name not in self.workers:
            return f"Worker {worker_name} not found"

        worker = self.workers[worker_name]

        # Create temporary user proxy for delegation
        proxy = autogen.UserProxyAgent(
            name="Delegator",
            human_input_mode="NEVER",
            max_consecutive_auto_reply=5
        )

        await proxy.a_initiate_chat(
            worker,
            message=task
        )

        result = worker.last_message()["content"]
        self.results[worker_name] = result

        return result

    async def a_generate_reply(
        self,
        messages: list = None,
        sender: "ConversableAgent" = None,
        **kwargs
    ):
        """Generate reply with delegation logic"""
        if not messages:
            return None

        last_message = messages[-1].get("content", "")

        # Analyze task and decide delegation
        analysis = await self._analyze_task(last_message)

        if analysis.get("delegate_to"):
            result = await self.delegate_task(
                analysis["task"],
                analysis["delegate_to"]
            )
            return f"[Delegated to {analysis['delegate_to']}]\n\nResult:\n{result}"

        # Handle directly if no delegation needed
        return await super().a_generate_reply(messages, sender, **kwargs)

    async def _analyze_task(self, task: str) -> dict:
        """Analyze task to determine delegation"""
        # Use LLM to analyze
        response = await self.llm_client.chat.completions.create(
            model="gpt-4",
            messages=[{
                "role": "user",
                "content": f"""Analyze this task and decide which worker should handle it.
                Available workers: {list(self.workers.keys())}
                Task: {task}

                Respond with JSON: {{"delegate_to": "worker_name" or null, "task": "refined task"}}"""
            }]
        )

        return json.loads(response.choices[0].message.content)
```

## Composing Custom Agents

### Agent with Capabilities

```python
class Capability:
    """Base capability that can be added to agents"""

    def enhance(self, agent: ConversableAgent):
        """Enhance agent with this capability"""
        raise NotImplementedError

class LoggingCapability(Capability):
    """Add logging to agent"""

    def __init__(self, log_file: str):
        self.log_file = log_file

    def enhance(self, agent: ConversableAgent):
        original_receive = agent.a_receive

        async def logged_receive(*args, **kwargs):
            with open(self.log_file, 'a') as f:
                f.write(f"{datetime.utcnow()}: {args}\n")
            return await original_receive(*args, **kwargs)

        agent.a_receive = logged_receive

class RateLimitCapability(Capability):
    """Add rate limiting to agent"""

    def __init__(self, max_per_minute: int = 10):
        self.max_per_minute = max_per_minute
        self.calls = []

    def enhance(self, agent: ConversableAgent):
        original_generate = agent.a_generate_reply

        async def rate_limited_generate(*args, **kwargs):
            now = datetime.utcnow()
            self.calls = [c for c in self.calls if (now - c).seconds < 60]

            if len(self.calls) >= self.max_per_minute:
                wait_time = 60 - (now - self.calls[0]).seconds
                await asyncio.sleep(wait_time)

            self.calls.append(now)
            return await original_generate(*args, **kwargs)

        agent.a_generate_reply = rate_limited_generate

# Usage
agent = CustomAgent(name="MyAgent", llm_config=llm_config)
LoggingCapability("agent.log").enhance(agent)
RateLimitCapability(max_per_minute=20).enhance(agent)
```

### Agent Factory

```python
class AgentFactory:
    """Factory for creating configured agents"""

    def __init__(self, default_llm_config: dict):
        self.default_llm_config = default_llm_config
        self.templates = {}

    def register_template(
        self,
        name: str,
        agent_class: type,
        config: dict
    ):
        """Register an agent template"""
        self.templates[name] = {
            "class": agent_class,
            "config": config
        }

    def create(
        self,
        template_name: str,
        agent_name: str,
        **overrides
    ) -> ConversableAgent:
        """Create agent from template"""
        if template_name not in self.templates:
            raise ValueError(f"Unknown template: {template_name}")

        template = self.templates[template_name]
        config = {**template["config"], **overrides}

        return template["class"](
            name=agent_name,
            llm_config=self.default_llm_config,
            **config
        )

# Usage
factory = AgentFactory(default_llm_config=llm_config)

factory.register_template(
    "researcher",
    ConversableAgent,
    {"system_message": "You are a research specialist."}
)

factory.register_template(
    "coder",
    ConversableAgent,
    {"system_message": "You are a Python expert."}
)

researcher = factory.create("researcher", "ResearchAgent1")
coder = factory.create("coder", "CoderAgent1")
```

## Testing Custom Agents

```python
import pytest

class TestCustomAgent:
    @pytest.fixture
    def agent(self):
        return CustomAgent(
            name="TestAgent",
            llm_config={"model": "gpt-4"},
            system_message="You are a test agent."
        )

    async def test_preprocess(self, agent):
        message = "Hello"
        processed = await agent._preprocess(message)

        assert "timestamp" in processed
        assert processed["processed_by"] == "TestAgent"

    async def test_state_update(self, agent):
        await agent._postprocess()
        assert "last_activity" in agent.state

    async def test_message_handling(self, agent):
        sender = autogen.UserProxyAgent(name="User", human_input_mode="NEVER")

        # Mock LLM response
        agent.generate_reply = lambda *args, **kwargs: "Test response"

        await agent.a_receive(
            {"content": "Test message"},
            sender
        )

        assert agent.last_message() is not None
```

## Summary

| Agent Type | Use Case | Complexity |
|------------|----------|------------|
| ConversableAgent | Base customization | Low |
| RAG Agent | Knowledge retrieval | Medium |
| Stateful Agent | Persistent memory | Medium |
| Multi-Modal | Images + Text | High |
| Supervisor | Task delegation | High |
| Capability-based | Modular features | Medium |
