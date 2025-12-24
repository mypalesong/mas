---
sidebar_position: 8
title: Consensus Mechanisms
description: Achieving consensus in Multi-Agent Systems for collaborative decision-making
---

# Consensus Mechanisms

## Overview

In Multi-Agent Systems, agents often need to reach agreement on shared decisions, resource allocation, or task outcomes. This document covers various consensus mechanisms applicable to MAS architectures.

## Consensus Requirements

### When Consensus is Needed

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      Consensus Scenarios in MAS                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. Task Assignment                                                          │
│     ┌─────────┐      ┌─────────┐      ┌─────────┐                          │
│     │ Agent A │      │ Agent B │      │ Agent C │                          │
│     │  Vote   │      │  Vote   │      │  Vote   │                          │
│     └────┬────┘      └────┬────┘      └────┬────┘                          │
│          │               │               │                                   │
│          └───────────────┼───────────────┘                                   │
│                          ▼                                                   │
│                    ┌──────────┐                                             │
│                    │ Consensus│  →  Agent B selected                        │
│                    └──────────┘                                             │
│                                                                              │
│  2. Result Validation                                                        │
│     Multiple agents verify output before acceptance                          │
│                                                                              │
│  3. Resource Allocation                                                      │
│     Agents agree on shared resource distribution                            │
│                                                                              │
│  4. Conflict Resolution                                                      │
│     Resolve contradictory agent outputs                                      │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Voting-Based Consensus

### Majority Voting

```python
from dataclasses import dataclass
from typing import List, Dict, Any, Optional
from collections import Counter

@dataclass
class Vote:
    agent_id: str
    choice: str
    confidence: float
    timestamp: str
    rationale: Optional[str] = None

class MajorityVoting:
    """Simple majority voting consensus"""

    def __init__(self, quorum: float = 0.5):
        self.quorum = quorum
        self.votes: Dict[str, Vote] = {}

    def submit_vote(self, vote: Vote) -> None:
        """Submit a vote from an agent"""
        self.votes[vote.agent_id] = vote

    def get_result(
        self,
        required_participants: List[str]
    ) -> Optional[ConsensusResult]:
        """Calculate consensus result"""
        # Check if quorum is met
        participating = len(self.votes)
        required = len(required_participants)

        if participating / required < self.quorum:
            return None  # Quorum not met

        # Count votes
        choices = [v.choice for v in self.votes.values()]
        counter = Counter(choices)
        winner, count = counter.most_common(1)[0]

        # Check for majority
        if count / participating > 0.5:
            return ConsensusResult(
                decision=winner,
                vote_count=count,
                total_votes=participating,
                consensus_type="majority",
                participating_agents=list(self.votes.keys())
            )

        return None  # No majority

@dataclass
class ConsensusResult:
    decision: str
    vote_count: int
    total_votes: int
    consensus_type: str
    participating_agents: List[str]
    confidence: float = 0.0
```

### Weighted Voting

```python
class WeightedVoting:
    """Voting with agent-specific weights based on expertise"""

    def __init__(self, agent_weights: Dict[str, float]):
        self.agent_weights = agent_weights
        self.votes: Dict[str, Vote] = {}

    def submit_vote(self, vote: Vote) -> None:
        self.votes[vote.agent_id] = vote

    def get_result(self) -> ConsensusResult:
        """Calculate weighted consensus"""
        weighted_scores: Dict[str, float] = {}

        for agent_id, vote in self.votes.items():
            weight = self.agent_weights.get(agent_id, 1.0)
            adjusted_weight = weight * vote.confidence

            if vote.choice not in weighted_scores:
                weighted_scores[vote.choice] = 0
            weighted_scores[vote.choice] += adjusted_weight

        # Find winner
        winner = max(weighted_scores, key=weighted_scores.get)
        total_weight = sum(weighted_scores.values())

        return ConsensusResult(
            decision=winner,
            vote_count=len([
                v for v in self.votes.values()
                if v.choice == winner
            ]),
            total_votes=len(self.votes),
            consensus_type="weighted",
            participating_agents=list(self.votes.keys()),
            confidence=weighted_scores[winner] / total_weight
        )
```

### Borda Count

```python
class BordaCount:
    """Borda count for ranked preferences"""

    def __init__(self, alternatives: List[str]):
        self.alternatives = alternatives
        self.rankings: Dict[str, List[str]] = {}

    def submit_ranking(
        self,
        agent_id: str,
        ranking: List[str]
    ) -> None:
        """Submit ranked preferences (best to worst)"""
        self.rankings[agent_id] = ranking

    def calculate_scores(self) -> Dict[str, float]:
        """Calculate Borda scores"""
        n = len(self.alternatives)
        scores = {alt: 0.0 for alt in self.alternatives}

        for ranking in self.rankings.values():
            for position, choice in enumerate(ranking):
                # Points = n - position (first gets n-1, last gets 0)
                scores[choice] += (n - 1 - position)

        return scores

    def get_result(self) -> ConsensusResult:
        scores = self.calculate_scores()
        winner = max(scores, key=scores.get)

        return ConsensusResult(
            decision=winner,
            vote_count=int(scores[winner]),
            total_votes=len(self.rankings),
            consensus_type="borda",
            participating_agents=list(self.rankings.keys())
        )
```

## Auction-Based Consensus

### Contract Net Protocol

```python
from enum import Enum
from typing import Callable

class AuctionPhase(Enum):
    ANNOUNCEMENT = "announcement"
    BIDDING = "bidding"
    EVALUATION = "evaluation"
    AWARDING = "awarding"
    EXECUTION = "execution"

@dataclass
class TaskAnnouncement:
    task_id: str
    task_type: str
    requirements: Dict[str, Any]
    deadline: str
    announcer_id: str

@dataclass
class Bid:
    task_id: str
    bidder_id: str
    proposed_cost: float
    estimated_time: int
    capability_score: float
    timestamp: str

class ContractNet:
    """Contract Net Protocol for task allocation"""

    def __init__(self, timeout_seconds: int = 30):
        self.timeout = timeout_seconds
        self.announcements: Dict[str, TaskAnnouncement] = {}
        self.bids: Dict[str, List[Bid]] = {}

    async def announce_task(
        self,
        announcement: TaskAnnouncement,
        potential_bidders: List[str]
    ) -> List[Bid]:
        """Announce task and collect bids"""
        self.announcements[announcement.task_id] = announcement
        self.bids[announcement.task_id] = []

        # Broadcast announcement
        await self._broadcast(announcement, potential_bidders)

        # Wait for bids
        await asyncio.sleep(self.timeout)

        return self.bids[announcement.task_id]

    def submit_bid(self, bid: Bid) -> None:
        """Submit a bid for a task"""
        if bid.task_id in self.bids:
            self.bids[bid.task_id].append(bid)

    def evaluate_bids(
        self,
        task_id: str,
        evaluation_fn: Optional[Callable[[Bid], float]] = None
    ) -> Optional[Bid]:
        """Evaluate bids and select winner"""
        bids = self.bids.get(task_id, [])

        if not bids:
            return None

        if evaluation_fn:
            scored_bids = [(bid, evaluation_fn(bid)) for bid in bids]
            winner = max(scored_bids, key=lambda x: x[1])[0]
        else:
            # Default: lowest cost wins
            winner = min(bids, key=lambda b: b.proposed_cost)

        return winner

    async def award_contract(
        self,
        task_id: str,
        winner: Bid
    ) -> bool:
        """Award contract to winning bidder"""
        # Notify winner
        await self._notify_winner(winner)

        # Notify losers
        for bid in self.bids[task_id]:
            if bid.bidder_id != winner.bidder_id:
                await self._notify_rejection(bid)

        return True
```

## Consensus with LLM Aggregation

### Multi-Agent Debate

```python
class AgentDebate:
    """Consensus through structured debate between agents"""

    def __init__(
        self,
        agents: List[Agent],
        moderator: Agent,
        max_rounds: int = 3
    ):
        self.agents = agents
        self.moderator = moderator
        self.max_rounds = max_rounds

    async def debate(
        self,
        topic: str,
        initial_positions: Dict[str, str]
    ) -> DebateResult:
        """Run debate to reach consensus"""
        positions = initial_positions.copy()
        debate_log = []

        for round_num in range(self.max_rounds):
            round_arguments = []

            # Each agent presents argument
            for agent in self.agents:
                argument = await agent.present_argument(
                    topic=topic,
                    own_position=positions[agent.agent_id],
                    other_positions={
                        k: v for k, v in positions.items()
                        if k != agent.agent_id
                    },
                    previous_arguments=debate_log
                )
                round_arguments.append(argument)

            debate_log.extend(round_arguments)

            # Agents can update positions
            for agent in self.agents:
                new_position = await agent.reconsider_position(
                    topic=topic,
                    current_position=positions[agent.agent_id],
                    all_arguments=round_arguments
                )
                positions[agent.agent_id] = new_position

            # Check for consensus
            if len(set(positions.values())) == 1:
                return DebateResult(
                    consensus_reached=True,
                    final_position=list(positions.values())[0],
                    rounds_taken=round_num + 1,
                    debate_log=debate_log
                )

        # No consensus - moderator decides
        final_decision = await self.moderator.make_decision(
            topic=topic,
            final_positions=positions,
            debate_log=debate_log
        )

        return DebateResult(
            consensus_reached=False,
            final_position=final_decision,
            rounds_taken=self.max_rounds,
            debate_log=debate_log,
            decided_by_moderator=True
        )

@dataclass
class DebateResult:
    consensus_reached: bool
    final_position: str
    rounds_taken: int
    debate_log: List[Argument]
    decided_by_moderator: bool = False
```

### Ensemble Output Aggregation

```python
class EnsembleAggregator:
    """Aggregate outputs from multiple agents"""

    async def aggregate_text_outputs(
        self,
        outputs: List[AgentOutput],
        aggregation_prompt: str
    ) -> str:
        """Aggregate text outputs using an LLM"""
        prompt = f"""
        You are tasked with synthesizing multiple agent outputs
        into a single coherent response.

        {aggregation_prompt}

        Agent Outputs:
        {self._format_outputs(outputs)}

        Please provide a synthesized response that:
        1. Incorporates the strongest points from each output
        2. Resolves any contradictions
        3. Presents a unified perspective
        """

        return await self.aggregator_llm.generate(prompt)

    async def aggregate_structured_outputs(
        self,
        outputs: List[Dict[str, Any]],
        schema: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Aggregate structured outputs"""
        aggregated = {}

        for field, field_type in schema.items():
            values = [o.get(field) for o in outputs if field in o]

            if field_type == "numeric":
                # Use median for numeric fields
                aggregated[field] = statistics.median(values)
            elif field_type == "categorical":
                # Use mode for categorical
                aggregated[field] = Counter(values).most_common(1)[0][0]
            elif field_type == "list":
                # Union of all lists
                aggregated[field] = list(set(
                    item for v in values for item in v
                ))
            elif field_type == "text":
                # Use LLM to merge
                aggregated[field] = await self._merge_text_field(
                    field, values
                )

        return aggregated
```

## Consensus in Temporal Workflows

```python
from temporalio import workflow, activity

@workflow.defn
class ConsensusWorkflow:
    """Temporal workflow for distributed consensus"""

    @workflow.run
    async def run(self, request: ConsensusRequest) -> ConsensusResult:
        # Phase 1: Collect votes from all agents
        vote_futures = [
            workflow.execute_activity(
                collect_vote,
                agent_id=agent_id,
                topic=request.topic,
                start_to_close_timeout=timedelta(seconds=30)
            )
            for agent_id in request.participating_agents
        ]

        votes = await asyncio.gather(
            *vote_futures,
            return_exceptions=True
        )

        # Filter out failed votes
        valid_votes = [v for v in votes if not isinstance(v, Exception)]

        # Phase 2: Check for immediate consensus
        if self._has_unanimous_consent(valid_votes):
            return ConsensusResult(
                decision=valid_votes[0].choice,
                consensus_type="unanimous"
            )

        # Phase 3: Apply consensus algorithm
        result = await workflow.execute_activity(
            run_consensus_algorithm,
            votes=valid_votes,
            algorithm=request.algorithm,
            start_to_close_timeout=timedelta(seconds=10)
        )

        # Phase 4: Notify all participants
        await workflow.execute_activity(
            notify_consensus_result,
            result=result,
            participants=request.participating_agents
        )

        return result

@activity.defn
async def collect_vote(agent_id: str, topic: str) -> Vote:
    """Activity to collect vote from an agent"""
    agent_client = await get_agent_client(agent_id)
    return await agent_client.request_vote(topic)
```

## Fault-Tolerant Consensus

### Handling Non-Responsive Agents

```python
class FaultTolerantConsensus:
    """Consensus that handles agent failures"""

    def __init__(
        self,
        agents: List[str],
        fault_threshold: float = 0.33
    ):
        self.agents = agents
        self.fault_threshold = fault_threshold
        self.responsive_agents: Set[str] = set()

    async def reach_consensus(
        self,
        topic: str,
        timeout: float = 30.0
    ) -> Optional[ConsensusResult]:
        """Attempt consensus with fault tolerance"""
        votes = {}
        start_time = asyncio.get_event_loop().time()

        # Collect votes with timeout
        async def collect_with_timeout(agent_id: str):
            try:
                vote = await asyncio.wait_for(
                    self._request_vote(agent_id, topic),
                    timeout=timeout
                )
                votes[agent_id] = vote
                self.responsive_agents.add(agent_id)
            except asyncio.TimeoutError:
                logger.warning(f"Agent {agent_id} timed out")
            except Exception as e:
                logger.error(f"Agent {agent_id} failed: {e}")

        await asyncio.gather(*[
            collect_with_timeout(agent_id)
            for agent_id in self.agents
        ])

        # Check if too many agents failed
        failed_ratio = 1 - (len(votes) / len(self.agents))
        if failed_ratio > self.fault_threshold:
            raise ConsensusFailure(
                f"Too many agents failed: {failed_ratio:.1%}"
            )

        # Calculate consensus from available votes
        return self._calculate_consensus(votes)
```

## Summary

| Mechanism | Use Case | Fault Tolerance | Complexity |
|-----------|----------|-----------------|------------|
| Majority Voting | Simple decisions | Moderate | Low |
| Weighted Voting | Expert panels | Moderate | Low |
| Borda Count | Ranked choices | High | Medium |
| Contract Net | Task allocation | High | Medium |
| Agent Debate | Complex reasoning | Low | High |
| Ensemble | Output merging | High | Medium |
