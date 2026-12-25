/** The Living Nexus test hook (`?qa=1` on the dev server, src/nexus/ui/CityRoot.tsx), typed once for every spec that uses it. */
interface NexusPose {
  clip: string;
  frame: number;
  state: string;
}
interface NexusMotion {
  pose: NexusPose;
  fam?: string;
  hostAttn: number;
  talking: string | null;
  visitors: { id: string; rig: boolean; near: boolean }[];
  patrol: NexusPose | null;
}
interface NexusHook {
  goto(space: string, anchor: string): Promise<void>;
  openBonds(): void;
  state(): { space: string; pos: [number, number]; face: string; motion: NexusMotion };
  rt: {
    avatar: { pos: [number, number] };
    current: { portal: { spot: [number, number] } };
    playMoment(id: string, at: [number, number]): void;
    setReduced(on: boolean): void;
    teleport(space: string, anchor: string): void;
    toScreen(p: [number, number]): [number, number];
    enter(space: string, anchor: string): Promise<void>;
  };
}
interface Window {
  __nexus?: NexusHook;
}
