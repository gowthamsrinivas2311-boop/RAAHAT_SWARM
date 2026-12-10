import type { AgentName } from "@/lib/schemas";

export interface AgentDefinition {
  name: AgentName;
  devanagari: string;
  meaning: string;
  role: string;
  purpose: string;
  color: string;
  inkColor: string;
  tintBg: string;
}

export const AGENTS: readonly AgentDefinition[] = [
  {
    name: "DRISHTI",
    devanagari: "दृष्टि",
    meaning: "Vision",
    role: "Monitor",
    purpose: "Watches weather, flags hazards",
    color: "#FFD23F",
    inkColor: "#0B1220",
    tintBg: "rgba(255, 210, 63, 0.14)",
  },
  {
    name: "BHANDAR",
    devanagari: "भंडार",
    meaning: "Storehouse",
    role: "Inventory",
    purpose: "Tracks stock across depots",
    color: "#35D07F",
    inkColor: "#0B1220",
    tintBg: "rgba(53, 208, 127, 0.14)",
  },
  {
    name: "MARG",
    devanagari: "मार्ग",
    meaning: "Path",
    role: "Routing",
    purpose: "Plots hazard-free routes",
    color: "#3DA5FF",
    inkColor: "#0B1220",
    tintBg: "rgba(61, 165, 255, 0.14)",
  },
  {
    name: "DOOT",
    devanagari: "दूत",
    meaning: "Messenger",
    role: "Dispatch",
    purpose: "Dispatches vehicles and alerts",
    color: "#FF5D8F",
    inkColor: "#0B1220",
    tintBg: "rgba(255, 93, 143, 0.14)",
  },
  {
    name: "SARATHI",
    devanagari: "सारथी",
    meaning: "Charioteer",
    role: "Orchestrator",
    purpose: "Orchestrates the swarm",
    color: "#B794F6",
    inkColor: "#0B1220",
    tintBg: "rgba(183, 148, 246, 0.14)",
  },
] as const;

export const AGENT_MAP: Record<AgentName, AgentDefinition> = AGENTS.reduce(
  (acc, agent) => {
    acc[agent.name] = agent;
    return acc;
  },
  {} as Record<AgentName, AgentDefinition>
);
