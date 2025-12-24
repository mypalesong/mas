---
sidebar_position: 3
title: System Topology
description: Network architecture and deployment topology for Multi-Agent Systems
---

# System Topology

## Overview

This document describes the network architecture and deployment topology for the Multi-Agent System, covering both development and production environments.

## Logical Architecture

```
┌────────────────────────────────────────────────────────────────────────────────┐
│                              External Clients                                   │
│                    (API Gateway / Load Balancer / CDN)                         │
└─────────────────────────────────┬──────────────────────────────────────────────┘
                                  │
┌─────────────────────────────────┴──────────────────────────────────────────────┐
│                           API Gateway Layer                                     │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐                │
│  │   REST API      │  │   WebSocket     │  │   gRPC          │                │
│  │   Gateway       │  │   Gateway       │  │   Gateway       │                │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘                │
└───────────┼────────────────────┼────────────────────┼──────────────────────────┘
            │                    │                    │
┌───────────┴────────────────────┴────────────────────┴──────────────────────────┐
│                           Service Mesh (Istio/Linkerd)                          │
├────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                        Agent Orchestration Layer                         │   │
│  │  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐                │   │
│  │  │   Temporal    │  │   Temporal    │  │   Temporal    │                │   │
│  │  │   Frontend    │  │   History     │  │   Matching    │                │   │
│  │  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘                │   │
│  │          └──────────────────┴──────────────────┘                         │   │
│  └─────────────────────────────────┬───────────────────────────────────────┘   │
│                                    │                                            │
│  ┌─────────────────────────────────┴───────────────────────────────────────┐   │
│  │                          Agent Pool Layer                                │   │
│  │                                                                          │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐ │   │
│  │  │  LangGraph   │  │   AutoGen    │  │   Custom     │  │  Specialist  │ │   │
│  │  │   Agents     │  │   Agents     │  │   Agents     │  │   Agents     │ │   │
│  │  │   Pool       │  │   Pool       │  │   Pool       │  │   Pool       │ │   │
│  │  │  (n=3-10)    │  │  (n=3-10)    │  │  (n=3-10)    │  │  (n=3-10)    │ │   │
│  │  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘ │   │
│  │         └─────────────────┴─────────────────┴─────────────────┘          │   │
│  └─────────────────────────────────┬───────────────────────────────────────┘   │
│                                    │                                            │
│  ┌─────────────────────────────────┴───────────────────────────────────────┐   │
│  │                        Message Bus Layer                                 │   │
│  │  ┌───────────────────────────────────────────────────────────────────┐  │   │
│  │  │                    Kafka / Redis Streams                           │  │   │
│  │  │   ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐              │  │   │
│  │  │   │ Topic A │  │ Topic B │  │ Topic C │  │ Topic N │              │  │   │
│  │  │   │(Tasks)  │  │(Results)│  │(Events) │  │(...)    │              │  │   │
│  │  │   └─────────┘  └─────────┘  └─────────┘  └─────────┘              │  │   │
│  │  └───────────────────────────────────────────────────────────────────┘  │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                 │
└────────────────────────────────────────────────────────────────────────────────┘
                                    │
┌───────────────────────────────────┴────────────────────────────────────────────┐
│                              Data Layer                                         │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐   │
│  │    Neo4j      │  │    Redis      │  │  PostgreSQL   │  │  Object Store │   │
│  │  (Knowledge)  │  │   (Cache)     │  │  (State)      │  │   (S3/Minio)  │   │
│  │   Cluster     │  │   Cluster     │  │   Cluster     │  │               │   │
│  └───────────────┘  └───────────────┘  └───────────────┘  └───────────────┘   │
└────────────────────────────────────────────────────────────────────────────────┘
                                    │
┌───────────────────────────────────┴────────────────────────────────────────────┐
│                          Observability Layer                                    │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐   │
│  │    Grafana    │  │    Tempo      │  │     Loki      │  │    Jaeger     │   │
│  │  (Dashboard)  │  │   (Traces)    │  │    (Logs)     │  │   (Traces)    │   │
│  └───────────────┘  └───────────────┘  └───────────────┘  └───────────────┘   │
│                            ▲                  ▲                  ▲              │
│                            └──────────────────┴──────────────────┘              │
│                                        │                                        │
│                           ┌────────────┴────────────┐                          │
│                           │   OTEL Collector        │                          │
│                           │   (Metrics/Traces/Logs) │                          │
│                           └─────────────────────────┘                          │
└────────────────────────────────────────────────────────────────────────────────┘
```

## Kubernetes Deployment Topology

### Namespace Organization

```yaml
# namespace-structure.yaml
namespaces:
  mas-agents:
    description: "Agent workloads"
    resource_quota:
      requests.cpu: "20"
      requests.memory: "40Gi"
      limits.cpu: "40"
      limits.memory: "80Gi"

  mas-orchestration:
    description: "Temporal and workflow management"
    resource_quota:
      requests.cpu: "8"
      requests.memory: "16Gi"

  mas-data:
    description: "Data stores and caches"
    resource_quota:
      requests.cpu: "16"
      requests.memory: "64Gi"

  mas-observability:
    description: "Monitoring and tracing"
    resource_quota:
      requests.cpu: "8"
      requests.memory: "32Gi"

  mas-policy:
    description: "OPA and security policies"
    resource_quota:
      requests.cpu: "4"
      requests.memory: "8Gi"
```

### Node Pool Configuration

```yaml
# node-pools.yaml
nodePools:
  - name: agent-pool
    machineType: n2-standard-8
    minNodes: 3
    maxNodes: 20
    labels:
      workload-type: agent
    taints:
      - key: workload
        value: agent
        effect: NoSchedule

  - name: data-pool
    machineType: n2-highmem-8
    minNodes: 3
    maxNodes: 6
    labels:
      workload-type: data
    taints:
      - key: workload
        value: data
        effect: NoSchedule

  - name: observability-pool
    machineType: n2-standard-4
    minNodes: 2
    maxNodes: 4
    labels:
      workload-type: observability
```

## Network Architecture

### Service Communication

```
┌─────────────────────────────────────────────────────────────────┐
│                    Virtual Private Cloud (VPC)                   │
│                                                                  │
│  ┌────────────────────┐      ┌────────────────────┐            │
│  │   Public Subnet    │      │   Private Subnet   │            │
│  │                    │      │                    │            │
│  │  ┌──────────────┐  │      │  ┌──────────────┐  │            │
│  │  │ Load Balancer│  │      │  │ Agent Pods   │  │            │
│  │  │ (Ingress)    │  │ ───► │  │              │  │            │
│  │  └──────────────┘  │      │  └──────────────┘  │            │
│  │                    │      │                    │            │
│  │  ┌──────────────┐  │      │  ┌──────────────┐  │            │
│  │  │ NAT Gateway  │ ◄│───── │  │ Data Stores  │  │            │
│  │  │              │  │      │  │              │  │            │
│  │  └──────────────┘  │      │  └──────────────┘  │            │
│  └────────────────────┘      └────────────────────┘            │
│                                                                  │
│  Network Policies:                                               │
│  - Agent ↔ Agent: Allowed (mesh)                                │
│  - Agent → Data: Allowed                                         │
│  - Data → Agent: Denied                                          │
│  - External → Agent: Via Ingress only                           │
└─────────────────────────────────────────────────────────────────┘
```

### Network Policies

```yaml
# network-policy-agents.yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: agent-network-policy
  namespace: mas-agents
spec:
  podSelector:
    matchLabels:
      app.kubernetes.io/component: agent
  policyTypes:
    - Ingress
    - Egress
  ingress:
    # Allow from other agents
    - from:
        - namespaceSelector:
            matchLabels:
              name: mas-agents
        - podSelector:
            matchLabels:
              app.kubernetes.io/component: agent
      ports:
        - protocol: TCP
          port: 8080
    # Allow from Temporal
    - from:
        - namespaceSelector:
            matchLabels:
              name: mas-orchestration
      ports:
        - protocol: TCP
          port: 8080
  egress:
    # Allow to data stores
    - to:
        - namespaceSelector:
            matchLabels:
              name: mas-data
      ports:
        - protocol: TCP
          port: 7687  # Neo4j
        - protocol: TCP
          port: 6379  # Redis
        - protocol: TCP
          port: 5432  # PostgreSQL
    # Allow to OTEL collector
    - to:
        - namespaceSelector:
            matchLabels:
              name: mas-observability
      ports:
        - protocol: TCP
          port: 4317  # OTLP gRPC
        - protocol: TCP
          port: 4318  # OTLP HTTP
```

## High Availability Configuration

### Multi-Zone Deployment

```yaml
# agent-deployment-ha.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: langgraph-agent
  namespace: mas-agents
spec:
  replicas: 6
  selector:
    matchLabels:
      app: langgraph-agent
  template:
    metadata:
      labels:
        app: langgraph-agent
    spec:
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels:
              app: langgraph-agent
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels:
              app: langgraph-agent
      affinity:
        podAntiAffinity:
          preferredDuringSchedulingIgnoredDuringExecution:
            - weight: 100
              podAffinityTerm:
                labelSelector:
                  matchLabels:
                    app: langgraph-agent
                topologyKey: kubernetes.io/hostname
```

### Data Store Replication

```
┌─────────────────────────────────────────────────────────────────┐
│                     Neo4j Causal Cluster                         │
│                                                                  │
│  Zone A              Zone B              Zone C                  │
│  ┌────────────┐     ┌────────────┐     ┌────────────┐          │
│  │   Core 1   │◄───►│   Core 2   │◄───►│   Core 3   │          │
│  │  (Leader)  │     │ (Follower) │     │ (Follower) │          │
│  └────────────┘     └────────────┘     └────────────┘          │
│        │                  │                  │                   │
│        ▼                  ▼                  ▼                   │
│  ┌────────────┐     ┌────────────┐     ┌────────────┐          │
│  │  Read      │     │  Read      │     │  Read      │          │
│  │  Replica 1 │     │  Replica 2 │     │  Replica 3 │          │
│  └────────────┘     └────────────┘     └────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

## Development Environment

### Local Docker Compose Topology

```yaml
# docker-compose.topology.yml
version: '3.9'

networks:
  mas-network:
    driver: bridge
    ipam:
      config:
        - subnet: 172.28.0.0/16

services:
  # Agent Services
  langgraph-agent:
    networks:
      mas-network:
        ipv4_address: 172.28.1.10
    ports:
      - "8081:8080"

  autogen-agent:
    networks:
      mas-network:
        ipv4_address: 172.28.1.11
    ports:
      - "8082:8080"

  # Orchestration
  temporal:
    networks:
      mas-network:
        ipv4_address: 172.28.2.10
    ports:
      - "7233:7233"
      - "8088:8088"

  # Data Stores
  neo4j:
    networks:
      mas-network:
        ipv4_address: 172.28.3.10
    ports:
      - "7474:7474"
      - "7687:7687"

  redis:
    networks:
      mas-network:
        ipv4_address: 172.28.3.11
    ports:
      - "6379:6379"

  # Message Bus
  kafka:
    networks:
      mas-network:
        ipv4_address: 172.28.4.10
    ports:
      - "9092:9092"

  # Observability
  otel-collector:
    networks:
      mas-network:
        ipv4_address: 172.28.5.10
    ports:
      - "4317:4317"
      - "4318:4318"

  grafana:
    networks:
      mas-network:
        ipv4_address: 172.28.5.11
    ports:
      - "3000:3000"
```

## Summary

The system topology is designed for:

1. **Scalability**: Horizontal scaling at every layer
2. **Resilience**: Multi-zone deployment with automatic failover
3. **Security**: Network isolation with explicit policies
4. **Observability**: Centralized telemetry collection
5. **Flexibility**: Supports both development and production environments
