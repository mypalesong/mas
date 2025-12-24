import React from 'react';
import ComponentCreator from '@docusaurus/ComponentCreator';

export default [
  {
    path: '/mas/ko/markdown-page',
    component: ComponentCreator('/mas/ko/markdown-page', 'd18'),
    exact: true
  },
  {
    path: '/mas/ko/',
    component: ComponentCreator('/mas/ko/', '380'),
    exact: true
  },
  {
    path: '/mas/ko/',
    component: ComponentCreator('/mas/ko/', 'f3e'),
    routes: [
      {
        path: '/mas/ko/',
        component: ComponentCreator('/mas/ko/', '1fb'),
        routes: [
          {
            path: '/mas/ko/',
            component: ComponentCreator('/mas/ko/', '5bb'),
            routes: [
              {
                path: '/mas/ko/architecture/',
                component: ComponentCreator('/mas/ko/architecture/', '04b'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/agent-lifecycle',
                component: ComponentCreator('/mas/ko/architecture/agent-lifecycle', '110'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/communication-patterns',
                component: ComponentCreator('/mas/ko/architecture/communication-patterns', '699'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/consensus-mechanisms',
                component: ComponentCreator('/mas/ko/architecture/consensus-mechanisms', 'fc4'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/design-principles',
                component: ComponentCreator('/mas/ko/architecture/design-principles', '854'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/fault-tolerance',
                component: ComponentCreator('/mas/ko/architecture/fault-tolerance', 'db7'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/message-protocols',
                component: ComponentCreator('/mas/ko/architecture/message-protocols', '88f'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/state-management',
                component: ComponentCreator('/mas/ko/architecture/state-management', '8ba'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/architecture/system-topology',
                component: ComponentCreator('/mas/ko/architecture/system-topology', '9c4'),
                exact: true,
                sidebar: "architectureSidebar"
              },
              {
                path: '/mas/ko/frameworks/autogen/code-execution',
                component: ComponentCreator('/mas/ko/frameworks/autogen/code-execution', 'eb6'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/autogen/conversation-patterns',
                component: ComponentCreator('/mas/ko/frameworks/autogen/conversation-patterns', 'eff'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/autogen/custom-agents',
                component: ComponentCreator('/mas/ko/frameworks/autogen/custom-agents', '015'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/autogen/group-chat',
                component: ComponentCreator('/mas/ko/frameworks/autogen/group-chat', '7af'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/autogen/overview',
                component: ComponentCreator('/mas/ko/frameworks/autogen/overview', 'd31'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/comparison',
                component: ComponentCreator('/mas/ko/frameworks/comparison', '4d8'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/langgraph/graph-architecture',
                component: ComponentCreator('/mas/ko/frameworks/langgraph/graph-architecture', '3b4'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/langgraph/human-in-loop',
                component: ComponentCreator('/mas/ko/frameworks/langgraph/human-in-loop', '9da'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/langgraph/memory-persistence',
                component: ComponentCreator('/mas/ko/frameworks/langgraph/memory-persistence', 'd3a'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/langgraph/overview',
                component: ComponentCreator('/mas/ko/frameworks/langgraph/overview', '324'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/frameworks/langgraph/state-machines',
                component: ComponentCreator('/mas/ko/frameworks/langgraph/state-machines', '7e7'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/implementation/best-practices/agent-design',
                component: ComponentCreator('/mas/ko/implementation/best-practices/agent-design', 'a07'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/best-practices/error-handling',
                component: ComponentCreator('/mas/ko/implementation/best-practices/error-handling', '09e'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/best-practices/performance',
                component: ComponentCreator('/mas/ko/implementation/best-practices/performance', '397'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/best-practices/testing',
                component: ComponentCreator('/mas/ko/implementation/best-practices/testing', '855'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/deployment/docker-compose',
                component: ComponentCreator('/mas/ko/implementation/deployment/docker-compose', '4db'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/deployment/kubernetes',
                component: ComponentCreator('/mas/ko/implementation/deployment/kubernetes', '8ea'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/deployment/monitoring-stack',
                component: ComponentCreator('/mas/ko/implementation/deployment/monitoring-stack', '1f1'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/development-setup',
                component: ComponentCreator('/mas/ko/implementation/development-setup', '2f6'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/project-structure',
                component: ComponentCreator('/mas/ko/implementation/project-structure', '886'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/quickstart',
                component: ComponentCreator('/mas/ko/implementation/quickstart', 'bc0'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/reference/code-generation-pipeline',
                component: ComponentCreator('/mas/ko/implementation/reference/code-generation-pipeline', 'da2'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/reference/multi-agent-orchestration',
                component: ComponentCreator('/mas/ko/implementation/reference/multi-agent-orchestration', 'cc9'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/implementation/reference/research-agent-system',
                component: ComponentCreator('/mas/ko/implementation/reference/research-agent-system', '90b'),
                exact: true,
                sidebar: "implementationSidebar"
              },
              {
                path: '/mas/ko/observability/agent-telemetry',
                component: ComponentCreator('/mas/ko/observability/agent-telemetry', 'ae3'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/grafana/agent-monitoring',
                component: ComponentCreator('/mas/ko/observability/grafana/agent-monitoring', '5e6'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/grafana/alerting',
                component: ComponentCreator('/mas/ko/observability/grafana/alerting', 'a6f'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/grafana/dashboards',
                component: ComponentCreator('/mas/ko/observability/grafana/dashboards', '671'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/logging/log-aggregation',
                component: ComponentCreator('/mas/ko/observability/logging/log-aggregation', 'f0e'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/logging/loki-architecture',
                component: ComponentCreator('/mas/ko/observability/logging/loki-architecture', '704'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/logging/structured-logging',
                component: ComponentCreator('/mas/ko/observability/logging/structured-logging', '1c0'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/otel/architecture',
                component: ComponentCreator('/mas/ko/observability/otel/architecture', 'b07'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/otel/collector-config',
                component: ComponentCreator('/mas/ko/observability/otel/collector-config', 'ffc'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/otel/instrumentation',
                component: ComponentCreator('/mas/ko/observability/otel/instrumentation', '3b5'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/otel/semantic-conventions',
                component: ComponentCreator('/mas/ko/observability/otel/semantic-conventions', '3b7'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/overview',
                component: ComponentCreator('/mas/ko/observability/overview', 'bc5'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/three-pillars',
                component: ComponentCreator('/mas/ko/observability/three-pillars', '7a4'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/tracing/concepts',
                component: ComponentCreator('/mas/ko/observability/tracing/concepts', 'bc0'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/tracing/jaeger-setup',
                component: ComponentCreator('/mas/ko/observability/tracing/jaeger-setup', 'e42'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/tracing/tempo-integration',
                component: ComponentCreator('/mas/ko/observability/tracing/tempo-integration', 'd22'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/observability/tracing/trace-analysis',
                component: ComponentCreator('/mas/ko/observability/tracing/trace-analysis', 'bb1'),
                exact: true,
                sidebar: "observabilitySidebar"
              },
              {
                path: '/mas/ko/orchestration/activity-patterns',
                component: ComponentCreator('/mas/ko/orchestration/activity-patterns', '4ce'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/orchestration/error-handling',
                component: ComponentCreator('/mas/ko/orchestration/error-handling', '83f'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/orchestration/saga-patterns',
                component: ComponentCreator('/mas/ko/orchestration/saga-patterns', '2cb'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/orchestration/temporal-overview',
                component: ComponentCreator('/mas/ko/orchestration/temporal-overview', 'bb7'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/orchestration/workflow-design',
                component: ComponentCreator('/mas/ko/orchestration/workflow-design', 'c7c'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/policy/agent-authorization',
                component: ComponentCreator('/mas/ko/policy/agent-authorization', 'a5e'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/policy/opa-overview',
                component: ComponentCreator('/mas/ko/policy/opa-overview', 'ce2'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/policy/policy-as-code',
                component: ComponentCreator('/mas/ko/policy/policy-as-code', 'bc4'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/policy/resource-policies',
                component: ComponentCreator('/mas/ko/policy/resource-policies', 'aac'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/storage/agent-knowledge-graph',
                component: ComponentCreator('/mas/ko/storage/agent-knowledge-graph', '46f'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/storage/graph-modeling',
                component: ComponentCreator('/mas/ko/storage/graph-modeling', '38b'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/storage/neo4j-overview',
                component: ComponentCreator('/mas/ko/storage/neo4j-overview', 'fc1'),
                exact: true,
                sidebar: "frameworksSidebar"
              },
              {
                path: '/mas/ko/storage/relationship-patterns',
                component: ComponentCreator('/mas/ko/storage/relationship-patterns', '953'),
                exact: true,
                sidebar: "frameworksSidebar"
              }
            ]
          }
        ]
      }
    ]
  },
  {
    path: '*',
    component: ComponentCreator('*'),
  },
];
