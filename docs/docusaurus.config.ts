import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'Multi-Agent System Architecture',
  tagline: 'Enterprise-Grade MAS Design with LangGraph, AutoGen, Temporal, and Observability Stack',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url: 'https://mypalesong.github.io',
  baseUrl: '/mas/',

  organizationName: 'mypalesong',
  projectName: 'mas',

  onBrokenLinks: 'throw',
  onBrokenMarkdownLinks: 'warn',

  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'ko'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: 'https://github.com/mypalesong/mas/tree/guide/docs/',
          routeBasePath: '/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: 'img/mas-social-card.png',
    colorMode: {
      defaultMode: 'dark',
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'MAS Architecture',
      logo: {
        alt: 'MAS Logo',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'architectureSidebar',
          position: 'left',
          label: 'Architecture',
        },
        {
          type: 'docSidebar',
          sidebarId: 'frameworksSidebar',
          position: 'left',
          label: 'Frameworks',
        },
        {
          type: 'docSidebar',
          sidebarId: 'observabilitySidebar',
          position: 'left',
          label: 'Observability',
        },
        {
          type: 'docSidebar',
          sidebarId: 'implementationSidebar',
          position: 'left',
          label: 'Implementation',
        },
        {
          href: 'https://github.com/mypalesong/mas',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Architecture Overview',
              to: '/',
            },
            {
              label: 'Agent Frameworks',
              to: '/frameworks/langgraph/overview',
            },
            {
              label: 'Observability',
              to: '/observability/overview',
            },
          ],
        },
        {
          title: 'Technologies',
          items: [
            {
              label: 'LangGraph',
              href: 'https://langchain-ai.github.io/langgraph/',
            },
            {
              label: 'AutoGen',
              href: 'https://microsoft.github.io/autogen/',
            },
            {
              label: 'Temporal',
              href: 'https://temporal.io/',
            },
          ],
        },
        {
          title: 'Observability Stack',
          items: [
            {
              label: 'OpenTelemetry',
              href: 'https://opentelemetry.io/',
            },
            {
              label: 'Grafana',
              href: 'https://grafana.com/',
            },
            {
              label: 'Jaeger',
              href: 'https://www.jaegertracing.io/',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Multi-Agent System Architecture Guide. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['python', 'go', 'yaml', 'bash', 'json', 'typescript'],
    },
    tableOfContents: {
      minHeadingLevel: 2,
      maxHeadingLevel: 4,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
