---
sidebar_position: 7
title: Message Protocols
description: Standardized message protocols for agent communication
---

# Message Protocols

## Overview

Standardized message protocols ensure consistent communication between agents regardless of their implementation framework. This document defines the core message structures and protocols used in the Multi-Agent System.

## Message Envelope

All messages in the system follow a common envelope structure:

```python
from dataclasses import dataclass, field
from typing import Any, Dict, Optional
from datetime import datetime
from enum import Enum
import uuid

class MessageType(Enum):
    REQUEST = "request"
    RESPONSE = "response"
    EVENT = "event"
    COMMAND = "command"
    QUERY = "query"
    NOTIFICATION = "notification"

class Priority(Enum):
    LOW = 0
    NORMAL = 1
    HIGH = 2
    CRITICAL = 3

@dataclass
class MessageEnvelope:
    """Universal message envelope for all agent communication"""

    # Identification
    message_id: str = field(default_factory=lambda: str(uuid.uuid4()))
    correlation_id: Optional[str] = None
    causation_id: Optional[str] = None

    # Routing
    source_agent_id: str = ""
    target_agent_id: Optional[str] = None  # None for broadcast
    reply_to: Optional[str] = None

    # Message metadata
    message_type: MessageType = MessageType.REQUEST
    content_type: str = "application/json"
    priority: Priority = Priority.NORMAL

    # Timing
    timestamp: str = field(
        default_factory=lambda: datetime.utcnow().isoformat()
    )
    expiration: Optional[str] = None
    ttl_ms: Optional[int] = None

    # Tracing
    trace_id: Optional[str] = None
    span_id: Optional[str] = None
    baggage: Dict[str, str] = field(default_factory=dict)

    # Payload
    payload: Dict[str, Any] = field(default_factory=dict)

    # Security
    auth_token: Optional[str] = None
    signature: Optional[str] = None
```

## Protocol Buffer Schema

```protobuf
// mas_protocol.proto
syntax = "proto3";

package mas.protocol.v1;

import "google/protobuf/any.proto";
import "google/protobuf/timestamp.proto";
import "google/protobuf/duration.proto";

// Message envelope
message MessageEnvelope {
  // Identification
  string message_id = 1;
  optional string correlation_id = 2;
  optional string causation_id = 3;

  // Routing
  string source_agent_id = 4;
  optional string target_agent_id = 5;
  optional string reply_to = 6;

  // Metadata
  MessageType message_type = 7;
  string content_type = 8;
  Priority priority = 9;

  // Timing
  google.protobuf.Timestamp timestamp = 10;
  optional google.protobuf.Timestamp expiration = 11;
  optional google.protobuf.Duration ttl = 12;

  // Tracing
  TraceContext trace_context = 13;

  // Payload
  google.protobuf.Any payload = 14;

  // Security
  optional string auth_token = 15;
  optional bytes signature = 16;
}

enum MessageType {
  MESSAGE_TYPE_UNSPECIFIED = 0;
  MESSAGE_TYPE_REQUEST = 1;
  MESSAGE_TYPE_RESPONSE = 2;
  MESSAGE_TYPE_EVENT = 3;
  MESSAGE_TYPE_COMMAND = 4;
  MESSAGE_TYPE_QUERY = 5;
  MESSAGE_TYPE_NOTIFICATION = 6;
}

enum Priority {
  PRIORITY_UNSPECIFIED = 0;
  PRIORITY_LOW = 1;
  PRIORITY_NORMAL = 2;
  PRIORITY_HIGH = 3;
  PRIORITY_CRITICAL = 4;
}

message TraceContext {
  string trace_id = 1;
  string span_id = 2;
  map<string, string> baggage = 3;
}
```

## Task Protocol

### Task Request

```python
@dataclass
class TaskRequest:
    """Request to execute a task"""
    task_id: str
    task_type: str
    description: str
    parameters: Dict[str, Any]
    constraints: TaskConstraints
    context: TaskContext

@dataclass
class TaskConstraints:
    """Constraints for task execution"""
    timeout_ms: int = 30000
    max_retries: int = 3
    required_capabilities: List[str] = field(default_factory=list)
    preferred_agent_id: Optional[str] = None
    deadline: Optional[str] = None

@dataclass
class TaskContext:
    """Context information for task execution"""
    conversation_id: Optional[str] = None
    workflow_id: Optional[str] = None
    parent_task_id: Optional[str] = None
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    environment: Dict[str, str] = field(default_factory=dict)
```

### Task Response

```python
class TaskStatus(Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    TIMEOUT = "timeout"

@dataclass
class TaskResponse:
    """Response to a task request"""
    task_id: str
    status: TaskStatus
    result: Optional[TaskResult] = None
    error: Optional[TaskError] = None
    metrics: TaskMetrics = field(default_factory=TaskMetrics)

@dataclass
class TaskResult:
    """Successful task result"""
    output: Dict[str, Any]
    artifacts: List[Artifact] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)

@dataclass
class TaskError:
    """Task execution error"""
    code: str
    message: str
    details: Dict[str, Any] = field(default_factory=dict)
    recoverable: bool = False
    stack_trace: Optional[str] = None

@dataclass
class TaskMetrics:
    """Task execution metrics"""
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    duration_ms: int = 0
    retry_count: int = 0
    tokens_used: int = 0
```

## Conversation Protocol

### Conversation Messages

```python
class MessageRole(Enum):
    SYSTEM = "system"
    USER = "user"
    ASSISTANT = "assistant"
    TOOL = "tool"
    FUNCTION = "function"

@dataclass
class ConversationMessage:
    """Message within a conversation"""
    message_id: str
    role: MessageRole
    content: str
    agent_id: str
    timestamp: str
    metadata: Dict[str, Any] = field(default_factory=dict)

    # For tool/function messages
    tool_call_id: Optional[str] = None
    tool_name: Optional[str] = None
    tool_result: Optional[Dict[str, Any]] = None

@dataclass
class ConversationTurn:
    """A complete turn in the conversation"""
    turn_id: str
    messages: List[ConversationMessage]
    active_agent: str
    next_agent: Optional[str] = None
    turn_metadata: Dict[str, Any] = field(default_factory=dict)
```

### Handoff Protocol

```python
@dataclass
class AgentHandoff:
    """Protocol for transferring control between agents"""
    handoff_id: str
    from_agent: str
    to_agent: str
    reason: str
    context: HandoffContext
    status: HandoffStatus = HandoffStatus.PENDING

@dataclass
class HandoffContext:
    """Context transferred during handoff"""
    conversation_history: List[ConversationMessage]
    task_state: Dict[str, Any]
    pending_actions: List[PendingAction]
    shared_memory: Dict[str, Any]

class HandoffStatus(Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    COMPLETED = "completed"
    FAILED = "failed"

# Handoff request/response
@dataclass
class HandoffRequest:
    handoff: AgentHandoff
    timeout_ms: int = 5000

@dataclass
class HandoffResponse:
    handoff_id: str
    status: HandoffStatus
    rejection_reason: Optional[str] = None
    acknowledgment_time: str = ""
```

## Event Protocol

### Domain Events

```python
@dataclass
class DomainEvent:
    """Base class for domain events"""
    event_id: str
    event_type: str
    aggregate_id: str
    aggregate_type: str
    occurred_at: str
    payload: Dict[str, Any]
    metadata: EventMetadata

@dataclass
class EventMetadata:
    """Event metadata for tracking and replay"""
    version: int
    correlation_id: str
    causation_id: Optional[str] = None
    user_id: Optional[str] = None
    trace_id: Optional[str] = None

# Specific events
@dataclass
class TaskCreatedEvent(DomainEvent):
    """Emitted when a new task is created"""
    event_type: str = "task.created"
    aggregate_type: str = "task"

@dataclass
class AgentStateChangedEvent(DomainEvent):
    """Emitted when agent state changes"""
    event_type: str = "agent.state_changed"
    aggregate_type: str = "agent"

@dataclass
class ConversationEndedEvent(DomainEvent):
    """Emitted when a conversation ends"""
    event_type: str = "conversation.ended"
    aggregate_type: str = "conversation"
```

## Serialization

### JSON Serialization

```python
import json
from dataclasses import asdict
from datetime import datetime
from enum import Enum

class MessageSerializer:
    """JSON serialization for messages"""

    @staticmethod
    def serialize(message: MessageEnvelope) -> str:
        """Serialize message to JSON"""
        def default(obj):
            if isinstance(obj, Enum):
                return obj.value
            if isinstance(obj, datetime):
                return obj.isoformat()
            raise TypeError(f"Not serializable: {type(obj)}")

        return json.dumps(asdict(message), default=default)

    @staticmethod
    def deserialize(data: str) -> MessageEnvelope:
        """Deserialize JSON to message"""
        raw = json.loads(data)

        # Convert enum strings back to enums
        raw['message_type'] = MessageType(raw['message_type'])
        raw['priority'] = Priority(raw['priority'])

        return MessageEnvelope(**raw)
```

### Protocol Buffer Serialization

```python
from google.protobuf.json_format import MessageToDict, ParseDict
from google.protobuf.any_pb2 import Any as AnyProto

class ProtobufSerializer:
    """Protocol buffer serialization"""

    @staticmethod
    def serialize(message: MessageEnvelope) -> bytes:
        """Serialize to protobuf binary"""
        proto = mas_protocol_pb2.MessageEnvelope()

        proto.message_id = message.message_id
        proto.source_agent_id = message.source_agent_id
        proto.message_type = getattr(
            mas_protocol_pb2.MessageType,
            f"MESSAGE_TYPE_{message.message_type.name}"
        )

        # Pack payload
        payload_proto = AnyProto()
        payload_proto.Pack(
            struct_pb2.Struct(fields=message.payload)
        )
        proto.payload.CopyFrom(payload_proto)

        return proto.SerializeToString()

    @staticmethod
    def deserialize(data: bytes) -> MessageEnvelope:
        """Deserialize from protobuf binary"""
        proto = mas_protocol_pb2.MessageEnvelope()
        proto.ParseFromString(data)

        return MessageEnvelope(
            message_id=proto.message_id,
            source_agent_id=proto.source_agent_id,
            message_type=MessageType[proto.message_type.name.replace(
                "MESSAGE_TYPE_", ""
            )],
            payload=MessageToDict(proto.payload)
        )
```

## Protocol Versioning

```python
class ProtocolVersion:
    """Protocol version management"""

    CURRENT_VERSION = "1.0"
    SUPPORTED_VERSIONS = ["1.0", "0.9"]

    @classmethod
    def negotiate(
        cls,
        client_versions: List[str]
    ) -> Optional[str]:
        """Negotiate protocol version"""
        for version in client_versions:
            if version in cls.SUPPORTED_VERSIONS:
                return version
        return None

    @classmethod
    def is_compatible(cls, version: str) -> bool:
        """Check if version is compatible"""
        return version in cls.SUPPORTED_VERSIONS

# Version header in messages
@dataclass
class VersionedMessage:
    protocol_version: str
    envelope: MessageEnvelope

    def validate(self) -> bool:
        return ProtocolVersion.is_compatible(self.protocol_version)
```

## Message Validation

```python
from pydantic import BaseModel, validator, ValidationError
from typing import Any

class MessageValidator(BaseModel):
    """Pydantic model for message validation"""

    message_id: str
    source_agent_id: str
    message_type: str
    payload: Dict[str, Any]

    @validator('message_id')
    def validate_uuid(cls, v):
        try:
            uuid.UUID(v)
        except ValueError:
            raise ValueError('Invalid message ID format')
        return v

    @validator('message_type')
    def validate_type(cls, v):
        valid_types = [t.value for t in MessageType]
        if v not in valid_types:
            raise ValueError(f'Invalid message type: {v}')
        return v

def validate_message(message: MessageEnvelope) -> List[str]:
    """Validate a message and return errors"""
    errors = []

    try:
        MessageValidator(
            message_id=message.message_id,
            source_agent_id=message.source_agent_id,
            message_type=message.message_type.value,
            payload=message.payload
        )
    except ValidationError as e:
        errors.extend([err['msg'] for err in e.errors()])

    return errors
```

## Summary

| Protocol | Use Case | Format | Latency |
|----------|----------|--------|---------|
| Task Request/Response | Task execution | Protobuf/JSON | Low |
| Conversation | Multi-turn dialogue | JSON | Medium |
| Handoff | Agent transfer | Protobuf | Low |
| Events | State changes | JSON | Variable |
| Commands | Control messages | Protobuf | Very Low |
