import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  architectureSidebar: [
    {
      type: 'category',
      label: 'Architecture Overview',
      collapsed: false,
      items: [
        'architecture/index',
        'architecture/design-principles',
        'architecture/system-topology',
        'architecture/communication-patterns',
        'architecture/state-management',
      ],
    },
    {
      type: 'category',
      label: 'Core Concepts',
      items: [
        'architecture/agent-lifecycle',
        'architecture/message-protocols',
        'architecture/consensus-mechanisms',
        'architecture/fault-tolerance',
      ],
    },
  ],
  frameworksSidebar: [
    {
      type: 'category',
      label: 'Agent Frameworks',
      collapsed: false,
      items: [
        'frameworks/comparison',
        {
          type: 'category',
          label: 'LangGraph',
          items: [
            'frameworks/langgraph/overview',
            'frameworks/langgraph/graph-architecture',
            'frameworks/langgraph/state-machines',
            'frameworks/langgraph/memory-persistence',
            'frameworks/langgraph/human-in-loop',
          ],
        },
        {
          type: 'category',
          label: 'AutoGen',
          items: [
            'frameworks/autogen/overview',
            'frameworks/autogen/conversation-patterns',
            'frameworks/autogen/group-chat',
            'frameworks/autogen/code-execution',
            'frameworks/autogen/custom-agents',
          ],
        },
      ],
    },
    {
      type: 'category',
      label: 'Orchestration',
      items: [
        'orchestration/temporal-overview',
        'orchestration/workflow-design',
        'orchestration/activity-patterns',
        'orchestration/saga-patterns',
        'orchestration/error-handling',
      ],
    },
    {
      type: 'category',
      label: 'Data & Storage',
      items: [
        'storage/neo4j-overview',
        'storage/graph-modeling',
        'storage/agent-knowledge-graph',
        'storage/relationship-patterns',
      ],
    },
    {
      type: 'category',
      label: 'Policy & Security',
      items: [
        'policy/opa-overview',
        'policy/policy-as-code',
        'policy/agent-authorization',
        'policy/resource-policies',
      ],
    },
  ],
  observabilitySidebar: [
    {
      type: 'category',
      label: 'Observability Overview',
      collapsed: false,
      items: [
        'observability/overview',
        'observability/three-pillars',
        'observability/agent-telemetry',
      ],
    },
    {
      type: 'category',
      label: 'OpenTelemetry',
      items: [
        'observability/otel/architecture',
        'observability/otel/instrumentation',
        'observability/otel/collector-config',
        'observability/otel/semantic-conventions',
      ],
    },
    {
      type: 'category',
      label: 'Distributed Tracing',
      items: [
        'observability/tracing/concepts',
        'observability/tracing/jaeger-setup',
        'observability/tracing/tempo-integration',
        'observability/tracing/trace-analysis',
      ],
    },
    {
      type: 'category',
      label: 'Logging',
      items: [
        'observability/logging/loki-architecture',
        'observability/logging/log-aggregation',
        'observability/logging/structured-logging',
      ],
    },
    {
      type: 'category',
      label: 'Visualization',
      items: [
        'observability/grafana/dashboards',
        'observability/grafana/alerting',
        'observability/grafana/agent-monitoring',
      ],
    },
  ],
  implementationSidebar: [
    {
      type: 'category',
      label: 'Getting Started',
      collapsed: false,
      items: [
        'implementation/quickstart',
        'implementation/project-structure',
        'implementation/development-setup',
      ],
    },
    {
      type: 'category',
      label: 'Reference Architecture',
      items: [
        'implementation/reference/multi-agent-orchestration',
        'implementation/reference/research-agent-system',
        'implementation/reference/code-generation-pipeline',
      ],
    },
    {
      type: 'category',
      label: 'Deployment',
      items: [
        'implementation/deployment/docker-compose',
        'implementation/deployment/kubernetes',
        'implementation/deployment/monitoring-stack',
      ],
    },
    {
      type: 'category',
      label: 'Best Practices',
      items: [
        'implementation/best-practices/agent-design',
        'implementation/best-practices/error-handling',
        'implementation/best-practices/testing',
        'implementation/best-practices/performance',
      ],
    },
  ],
};

export default sidebars;
