import { Cpu, Database, Globe, Monitor, Package, Terminal, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Arrow, Box, Branches, Chip, Figure, Flow, Group } from './figure';

type Layer = { title: string; subtitle: string; icon: LucideIcon };

export const native: { clients: readonly Layer[]; core: Layer } = {
  clients: [
    { title: 'Swift SDK', subtitle: 'In an iPhone or Mac app', icon: Monitor },
    { title: 'CLI', subtitle: 'For agents, scripts and the terminal', icon: Terminal },
  ],
  core: { title: 'Rust core', subtitle: 'Sends requests, and can keep a working copy', icon: Cpu },
};

export const online: Layer = { title: 'TypeScript SDK', subtitle: 'In connectors, scripts and apps', icon: Package };

export const api: Layer = { title: 'HTTP API', subtitle: 'Every request carries a credential', icon: Globe };
export const keeps = ['One SQLite database', 'A folder of files'] as const;

export function WhatReachesIt({ caption }: { caption?: ReactNode }) {
  return (
    <Figure label="What reaches an instance: native and online clients, through the HTTP API" caption={caption} className="marfa-wr">
      <Branches
        rootAt="bottom"
        head="root"
        root={<Box className="marfa-wr-wide" icon={api.icon} title={api.title} subtitle={api.subtitle} />}
      >
        <Group label="Native clients" subtitle="Keep working offline">
          <Flow axis="down" align="stretch">
            {native.clients.map((layer) => (
              <Box key={layer.title} icon={layer.icon} title={layer.title} subtitle={layer.subtitle} />
            ))}
            <Arrow />
            <Box icon={native.core.icon} title={native.core.title} subtitle={native.core.subtitle} />
          </Flow>
        </Group>
        <Group label="Online clients" subtitle="Send each request straight to the API">
          <Flow axis="down" align="stretch">
            <Box icon={online.icon} title={online.title} subtitle={online.subtitle} />
          </Flow>
        </Group>
      </Branches>
      <Flow axis="down" className="marfa-wr-down">
        <Arrow />
        <Box className="marfa-wr-wide" tone="accent" icon={Database} title="Your instance" subtitle="The source of truth">
          {keeps.map((name) => (
            <Chip key={name}>{name}</Chip>
          ))}
        </Box>
      </Flow>
    </Figure>
  );
}
