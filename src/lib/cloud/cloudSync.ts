/**
 * Cloud backbone — local sync logic.
 *
 * Pure, deterministic helpers that describe what WOULD be synced and how to
 * reconcile local vs cloud state. No network calls live here — this module is
 * fully testable offline and drives the "explicit, non-destructive" sync model.
 *
 * Conflict model (per the spec):
 *   - local_newer          -> safe to push
 *   - cloud_newer          -> safe to pull
 *   - conflict             -> both changed since last sync => manual merge required
 */

import type { Project } from "@/types/schema";
import type {
  CloudArtifactType,
  CloudManifest,
  CloudManifestArtifact,
  CloudProject,
  CloudSyncDecision,
  CloudSyncStatus,
} from "./cloudTypes";

const MANIFEST_DISCLAIMER =
  "Architecture-sketch artifacts for expert review and hardware intelligence — never manufacturing-ready. " +
  "Cloud sync is explicit and non-destructive; review this manifest before uploading.";

/** UTF-8 byte length without needing Buffer (browser-safe). */
function byteLength(text: string): number {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text).length;
  // Fallback: approximate via encodeURIComponent.
  return unescape(encodeURIComponent(text)).length;
}

/**
 * Deterministic, dependency-free content hash (FNV-1a, 32-bit, hex).
 * Sufficient for change-detection / dedupe — NOT a cryptographic hash.
 */
export function contentHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export interface ManifestInput {
  filename: string;
  artifactType: CloudArtifactType;
  content: string;
  contentType: string;
}

/**
 * Build a local manifest of everything that would be pushed for a project.
 * Callers pass the already-serialized artifact contents (markdown, csv, json,
 * svg, etc.) produced by the existing export layer.
 */
export function buildCloudManifest(
  project: Project,
  ownerId: string,
  artifacts: ManifestInput[],
  now: string,
): CloudManifest {
  const manifestArtifacts: CloudManifestArtifact[] = artifacts.map((a) => {
    const sizeBytes = byteLength(a.content);
    return {
      artifactType: a.artifactType,
      filename: a.filename,
      contentType: a.contentType,
      hash: contentHash(a.content),
      sizeBytes,
      sourceRevision: project.revision,
    };
  });

  return {
    generatedAt: now,
    localProjectId: project.id,
    name: project.projectName,
    revision: project.revision,
    ownerId,
    schemaVersion: project.schemaVersion,
    artifacts: manifestArtifacts,
    totalArtifacts: manifestArtifacts.length,
    totalSizeBytes: manifestArtifacts.reduce((sum, a) => sum + a.sizeBytes, 0),
    disclaimer: MANIFEST_DISCLAIMER,
  };
}

/** Parse an ISO timestamp to epoch ms; returns 0 for empty/invalid. */
function toMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/**
 * Decide the sync status by comparing local vs cloud timestamps against the
 * last successful sync. Non-destructive: never auto-resolves a conflict.
 */
export function decideSync(
  localUpdatedAt: string,
  cloud: CloudProject | null,
): CloudSyncDecision {
  if (!cloud) {
    return {
      status: "local_only",
      localUpdatedAt,
      cloudUpdatedAt: null,
      lastSyncedAt: null,
      recommendation: "Not in cloud yet — push to create a cloud copy.",
      requiresManualMerge: false,
    };
  }

  const local = toMs(localUpdatedAt);
  const remote = toMs(cloud.updatedAt);
  const synced = toMs(cloud.lastSyncedAt);

  const localChanged = local > synced;
  const cloudChanged = remote > synced;

  let status: CloudSyncStatus;
  let recommendation: string;
  let requiresManualMerge = false;

  if (!localChanged && !cloudChanged) {
    status = "synced";
    recommendation = "Up to date. Nothing to sync.";
  } else if (localChanged && !cloudChanged) {
    status = "local_newer";
    recommendation = "Local has newer changes — push to cloud.";
  } else if (!localChanged && cloudChanged) {
    status = "cloud_newer";
    recommendation = "Cloud has newer changes — pull to local.";
  } else {
    status = "conflict";
    recommendation = "Both local and cloud changed since the last sync — manual merge required.";
    requiresManualMerge = true;
  }

  return {
    status,
    localUpdatedAt,
    cloudUpdatedAt: cloud.updatedAt,
    lastSyncedAt: cloud.lastSyncedAt,
    requiresManualMerge,
    recommendation,
  };
}

/** True when it is safe to push without risking overwriting newer cloud work. */
export function canPush(decision: CloudSyncDecision): boolean {
  return decision.status === "local_only" || decision.status === "local_newer";
}

/** True when it is safe to pull without discarding newer local work. */
export function canPull(decision: CloudSyncDecision): boolean {
  return decision.status === "cloud_newer";
}

/** Serialize a manifest for local export/import (offline round-trip). */
export function manifestToJson(manifest: CloudManifest): string {
  return JSON.stringify(manifest, null, 2);
}
