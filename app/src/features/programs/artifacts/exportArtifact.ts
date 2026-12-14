import { buildProgramSpineFromRow } from '@/lib/programSpineV1';
import type { ProgramArtifactContent, ProgramArtifactType } from './programArtifactTypes';
import { seedArtifactContentFromSpine } from './seedArtifactFromSpine';

/** Plain-text export for board / funder share paths (v1 — download as .txt). */
export function artifactToPlainText(title: string, content: ProgramArtifactContent): string {
  const sections = content?.sections ?? [];
  const body = sections
    .map((s) => `${s.heading}\n${'='.repeat(Math.min(s.heading.length, 40))}\n\n${s.bodyMarkdown}`)
    .join('\n\n---\n\n');
  return `${title}\n\n${body}`.trim();
}

export function downloadArtifactText(title: string, content: ProgramArtifactContent) {
  const text = artifactToPlainText(title, content);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[^\w\s-]/g, '').slice(0, 60) || 'artifact'}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildSeededArtifact(
  artifactType: ProgramArtifactType,
  programRow: Record<string, unknown>,
) {
  const spine = buildProgramSpineFromRow(
    programRow as Parameters<typeof buildProgramSpineFromRow>[0],
  );
  return seedArtifactContentFromSpine(artifactType, spine);
}
