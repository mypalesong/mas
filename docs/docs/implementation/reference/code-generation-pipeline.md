---
sidebar_position: 3
title: Code Generation Pipeline
description: Multi-agent system for code generation and review
---

# Code Generation Pipeline

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    Code Generation Pipeline                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│   Requirement: "Create a REST API for user management"                      │
│        │                                                                     │
│        ▼                                                                     │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                    Architect Agent                                   │   │
│   │  • Analyze requirements                                              │   │
│   │  • Design system structure                                           │   │
│   │  • Define interfaces                                                 │   │
│   └────────────────────────────┬────────────────────────────────────────┘   │
│                                │                                             │
│                ┌───────────────┼───────────────┐                            │
│                ▼               ▼               ▼                            │
│   ┌────────────────┐ ┌────────────────┐ ┌────────────────┐                 │
│   │  Code Generator│ │  Test Writer   │ │  Doc Writer    │                 │
│   │  Agent         │ │  Agent         │ │  Agent         │                 │
│   └───────┬────────┘ └───────┬────────┘ └───────┬────────┘                 │
│           │                  │                  │                           │
│           └──────────────────┼──────────────────┘                           │
│                              │                                               │
│                              ▼                                               │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │                    Code Reviewer Agent                               │   │
│   │  • Review code quality                                               │   │
│   │  • Check security issues                                             │   │
│   │  • Verify test coverage                                              │   │
│   └────────────────────────────┬────────────────────────────────────────┘   │
│                                │                                             │
│                         Pass / Fail                                         │
│                                │                                             │
│           ┌────────────────────┴────────────────────┐                       │
│           ▼                                         ▼                       │
│   ┌────────────────┐                       ┌────────────────┐              │
│   │   Refactor     │◄──────────────────────│   Finalize     │              │
│   │   Agent        │   (if issues found)   │   & Package    │              │
│   └────────────────┘                       └────────────────┘              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Implementation

### Architect Agent

```python
# src/agents/code/architect.py
from dataclasses import dataclass
from typing import List, Dict
from langchain_openai import ChatOpenAI

@dataclass
class SystemDesign:
    components: List[Dict[str, str]]
    interfaces: List[Dict[str, str]]
    dependencies: List[str]
    file_structure: Dict[str, List[str]]

class ArchitectAgent:
    def __init__(self):
        self.llm = ChatOpenAI(model="gpt-4", temperature=0.2)

    async def design(self, requirement: str) -> SystemDesign:
        response = await self.llm.ainvoke([
            {"role": "system", "content": """You are a software architect.
            Design a system based on requirements.
            Output JSON with: components, interfaces, dependencies, file_structure"""},
            {"role": "user", "content": requirement}
        ])

        design_data = json.loads(response.content)
        return SystemDesign(**design_data)
```

### Code Generator Agent

```python
# src/agents/code/generator.py
@dataclass
class GeneratedCode:
    filename: str
    content: str
    language: str

class CodeGeneratorAgent:
    def __init__(self):
        self.llm = ChatOpenAI(model="gpt-4", temperature=0.1)

    async def generate(
        self,
        design: SystemDesign,
        component: str
    ) -> List[GeneratedCode]:
        files = []

        for file_path in design.file_structure.get(component, []):
            code = await self._generate_file(design, component, file_path)
            files.append(GeneratedCode(
                filename=file_path,
                content=code,
                language=self._detect_language(file_path)
            ))

        return files

    async def _generate_file(
        self,
        design: SystemDesign,
        component: str,
        file_path: str
    ) -> str:
        context = f"""
Component: {component}
Interfaces: {design.interfaces}
Dependencies: {design.dependencies}
File: {file_path}
"""
        response = await self.llm.ainvoke([
            {"role": "system", "content": """Generate production-quality code.
            Follow best practices, add type hints, and include error handling."""},
            {"role": "user", "content": f"Generate code for:\n{context}"}
        ])
        return response.content

    def _detect_language(self, path: str) -> str:
        if path.endswith(".py"):
            return "python"
        elif path.endswith(".ts"):
            return "typescript"
        return "unknown"
```

### Code Reviewer Agent

```python
# src/agents/code/reviewer.py
@dataclass
class ReviewResult:
    passed: bool
    issues: List[Dict[str, str]]
    suggestions: List[str]
    security_concerns: List[str]

class CodeReviewerAgent:
    def __init__(self):
        self.llm = ChatOpenAI(model="gpt-4", temperature=0)

    async def review(self, code_files: List[GeneratedCode]) -> ReviewResult:
        all_issues = []
        all_suggestions = []
        all_security = []

        for file in code_files:
            result = await self._review_file(file)
            all_issues.extend(result.get("issues", []))
            all_suggestions.extend(result.get("suggestions", []))
            all_security.extend(result.get("security", []))

        passed = len(all_issues) == 0 and len(all_security) == 0

        return ReviewResult(
            passed=passed,
            issues=all_issues,
            suggestions=all_suggestions,
            security_concerns=all_security
        )

    async def _review_file(self, file: GeneratedCode) -> Dict:
        response = await self.llm.ainvoke([
            {"role": "system", "content": """Review code for:
            1. Bugs and issues
            2. Security vulnerabilities
            3. Best practice violations
            4. Performance concerns
            Output JSON with: issues, suggestions, security"""},
            {"role": "user", "content": f"File: {file.filename}\n```{file.language}\n{file.content}\n```"}
        ])
        return json.loads(response.content)
```

### Pipeline Coordinator

```python
# src/agents/code/pipeline.py
from langgraph.graph import StateGraph, START, END

class CodeGenerationPipeline:
    def __init__(self):
        self.architect = ArchitectAgent()
        self.generator = CodeGeneratorAgent()
        self.reviewer = CodeReviewerAgent()
        self.graph = self._build_graph()

    def _build_graph(self):
        graph = StateGraph(dict)

        graph.add_node("design", self.design_system)
        graph.add_node("generate", self.generate_code)
        graph.add_node("review", self.review_code)
        graph.add_node("refactor", self.refactor_code)
        graph.add_node("finalize", self.finalize)

        graph.add_edge(START, "design")
        graph.add_edge("design", "generate")
        graph.add_edge("generate", "review")
        graph.add_conditional_edges(
            "review",
            self.check_review_result,
            {"pass": "finalize", "fail": "refactor"}
        )
        graph.add_edge("refactor", "review")
        graph.add_edge("finalize", END)

        return graph.compile()

    async def design_system(self, state: dict) -> dict:
        design = await self.architect.design(state["requirement"])
        return {**state, "design": design}

    async def generate_code(self, state: dict) -> dict:
        all_files = []
        for component in state["design"].components:
            files = await self.generator.generate(
                state["design"],
                component["name"]
            )
            all_files.extend(files)
        return {**state, "code_files": all_files}

    async def review_code(self, state: dict) -> dict:
        result = await self.reviewer.review(state["code_files"])
        return {**state, "review_result": result, "review_attempts": state.get("review_attempts", 0) + 1}

    def check_review_result(self, state: dict) -> str:
        if state["review_result"].passed:
            return "pass"
        if state["review_attempts"] >= 3:
            return "pass"  # Max retries reached
        return "fail"

    async def refactor_code(self, state: dict) -> dict:
        # Refactor based on review feedback
        refactored = []
        for file in state["code_files"]:
            fixed = await self._apply_fixes(file, state["review_result"])
            refactored.append(fixed)
        return {**state, "code_files": refactored}

    async def finalize(self, state: dict) -> dict:
        return {**state, "status": "complete"}

    async def run(self, requirement: str) -> Dict:
        return await self.graph.ainvoke({"requirement": requirement})
```

## Summary

| Agent | Role | Output |
|-------|------|--------|
| Architect | System design | Structure |
| Generator | Write code | Files |
| Reviewer | Quality check | Issues |
| Refactor | Fix issues | Updated code |
