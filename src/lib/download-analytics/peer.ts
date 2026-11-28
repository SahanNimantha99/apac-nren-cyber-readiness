import type { Peer } from "./network";
const state = globalThis as typeof globalThis & {
  toolkitDownloadPeers?: Map<string, Peer>;
};
export const peers = (state.toolkitDownloadPeers ??= new Map<string, Peer>());
export const peerHeader = "x-toolkit-internal-download-handle";
