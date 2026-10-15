export interface GateVideoAsset {
  id: string;
  title: string;
  videoSrc: string;
  posterSrc: string;
  wallpaperSrc?: string;
  altText: string;
}

export const VISITOR_GATE_VIDEOS: readonly GateVideoAsset[] = [
  {
    id: "astronaut-beacon",
    title: "Astronaut Beacon",
    videoSrc: "/assets/videos/gate/astronaut-beacon.mp4",
    posterSrc: "/assets/images/gate/astronaut-beacon-poster.webp",
    wallpaperSrc: "/assets/images/gate/astronaut-beacon.webp",
    altText: "Astronaut standing before atmospheric light rays on a distant landscape",
  },
  {
    id: "astronaut-horizon",
    title: "Astronaut Horizon",
    videoSrc: "/assets/videos/gate/astronaut-horizon.mp4",
    posterSrc: "/assets/images/gate/astronaut-horizon-poster.webp",
    wallpaperSrc: "/assets/images/gate/astronaut-horizon.webp",
    altText: "Astronaut surveying a vast glowing horizon on a distant world",
  },
  {
    id: "astronaut-wormhole",
    title: "Astronaut Wormhole",
    videoSrc: "/assets/videos/gate/astronaut-wormhole.mp4",
    posterSrc: "/assets/images/gate/astronaut-wormhole-poster.webp",
    wallpaperSrc: "/assets/images/gate/astronaut-wormhole.webp",
    altText: "Astronaut drifting through an incandescent swirling cosmic wormhole",
  },
  {
    id: "astronaut-gargantua",
    title: "Astronaut Gargantua",
    videoSrc: "/assets/videos/gate/astronaut-gargantua.mp4",
    posterSrc: "/assets/images/gate/astronaut-gargantua-poster.webp",
    wallpaperSrc: "/assets/images/gate/astronaut-gargantua.webp",
    altText: "Astronaut floating before the colossal radiant accretion disk of Gargantua",
  },
  {
    id: "astronaut-relaxing",
    title: "Astronaut Solitude",
    videoSrc: "/assets/videos/gate/astronaut-relaxing.mp4",
    posterSrc: "/assets/images/gate/astronaut-relaxing-poster.webp",
    wallpaperSrc: "/assets/images/gate/astronaut-relaxing.webp",
    altText: "Astronaut sitting at peace on a shoreline looking into an alien planetary sky",
  },
] as const;

/**
 * Returns a randomly selected video asset from the registry.
 * Can take an optional seed or index for deterministic selection in tests.
 */
export function getRandomGateVideo(index?: number): GateVideoAsset {
  if (VISITOR_GATE_VIDEOS.length === 0) {
    throw new Error("[visitor-gate] No gate videos configured in VISITOR_GATE_VIDEOS.");
  }
  if (typeof index === "number" && index >= 0 && index < VISITOR_GATE_VIDEOS.length) {
    return VISITOR_GATE_VIDEOS[index];
  }
  const randomIndex = Math.floor(Math.random() * VISITOR_GATE_VIDEOS.length);
  return VISITOR_GATE_VIDEOS[randomIndex];
}
