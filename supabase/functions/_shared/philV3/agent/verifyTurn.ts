/** Verify fetched citations and staged actions before admitting answer text. */

// prettier-ignore
import { ASSIST_CAPS, joinSentenceSegments, markerToKey, splitSentenceSegments, stripEmDash } from '../skills/assist.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import type { RetrievedSource } from './types.ts';
// prettier-ignore
import { type AdmissionSegment, blockAttribution, indexStagedActionTargets, indexTurnCitations, isProductIdentity, labelSegment, MARKER_ALL_RE, MARKER_STRIP_RE, mergeTrailingMarkers, nonFactualLabel, splitAdmissionSegments, withTableHeadings } from './answerAdmission.ts';
import { CONTENT_GROUNDED_KINDS, extractFigures, unsupportedFigures } from './claimGrounding.ts';
import { indexCitedEvidence, isSampleAsTotal } from './sampleTotalGuard.ts';
import { isAblated } from '../ablation.ts';
import { resolvePackClauseCitation } from '../jurisdictionDirective.ts';
import { isUserMarker, uncitedShape } from './uncitedAdmission.ts';
import { stripOrphanFramingEntries } from './orphanFraming.ts';

const GROUNDED_ANSWER_CLAIM = 'grounded_answer';
const MAX_RECORDED_DROPPED_MARKERS = 10;
const PRESERVE_PROSE_ANSWER_MAX = 32_000;
const HAS_MARKER_RE = /\[[a-z_-]+:[^\]]+\]/i;
const MARKER_PARENS_RE = /\s*\(\s*\[[a-z_-]+:[^\]]+\](?:\s*[,;/]\s*\[[a-z_-]+:[^\]]+\])*\s*\)/gi;
const MARKER_SEQ_RE = /\s*\[[a-z_-]+:[^\]]+\](?:\s*[,;/]\s*\[[a-z_-]+:[^\]]+\])*/gi;

export function stripInlineMarkers(text: string): string {
  if (!HAS_MARKER_RE.test(text)) return text.trim();
  return text
    .replace(MARKER_PARENS_RE, '')
    .replace(MARKER_SEQ_RE, '')
    .replace(MARKER_STRIP_RE, '')
    .replace(/\s*\(\s*[,;]*\s*\)/g, '')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/(?:;\s*){2,}/g, '; ')
    .replace(/\s*[,;]+\s*([.?!)\]])/g, '$1')
    .replace(/\s+([.?!,;:)\]])/g, '$1')
    .replace(/\s*[,;]+\s*$/g, '')
    .trim();
}

export interface VerifyTurnArgs {
  text: string;
  retrieved: RetrievedSource[];
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
  stagedActions?: TaskActionV1[];
  requireEvidence?: boolean;
  preserveProse?: boolean;
}

export interface VerifyTurnDroppedMarker {
  marker: string;
  reason: 'not_in_index' | 'not_live' | 'unstaged_action' | 'not_in_source' | 'sample_as_total';
}

export interface VerifyTurnDropStats {
  sentencesIn: number;
  sentencesKept: number;
  droppedUnresolved: number;
  droppedUnstagedAction: number;
  droppedNotInSource: number;
  droppedForLength: number;
  keptByBlockAttribution: number;
  keptUncited: number;
  stripRatio: number;
  droppedMarkers: readonly VerifyTurnDroppedMarker[];
}

export interface VerifyTurnResult {
  text: string;
  citations: PhilV3Citation[];
  assertedClaims: string[];
  dropped: VerifyTurnDropStats;
}

function recordDroppedMarker(
  into: VerifyTurnDroppedMarker[],
  marker: string,
  reason: VerifyTurnDroppedMarker['reason'],
): void {
  if (into.length < MAX_RECORDED_DROPPED_MARKERS) into.push({ marker, reason });
}

export async function verifyTurn(args: VerifyTurnArgs): Promise<VerifyTurnResult> {
  const preserveProse = args.preserveProse === true;
  const { index, snippets, hasUserSources } = indexTurnCitations(args.retrieved);
  const actionIndex = indexStagedActionTargets(args.stagedActions);
  const citedEvidence = indexCitedEvidence(args.retrieved);
  const text = stripEmDash(args.text);
  const useBlocks = Boolean(args.requireEvidence) || preserveProse;
  const segments = (
    useBlocks ? splitAdmissionSegments(text) : mergeTrailingMarkers(splitSentenceSegments(text))
  ) as AdmissionSegment[];
  const licensedByBlock = useBlocks ? blockAttribution(segments) : new Map<number, string[]>();
  const liveCache = new Map<string, boolean>();
  const checkLive = async (key: string, c: PhilV3Citation): Promise<boolean> => {
    if (!liveCache.has(key)) liveCache.set(key, Boolean(await args.resolveCitation(c)));
    return liveCache.get(key) ?? false;
  };
  const turnSnippetParts: string[] = [];
  const seenTurnKeys = new Set<string>();
  for (const m of text.matchAll(MARKER_ALL_RE)) {
    const k = markerToKey(m[0].slice(1, -1));
    const cit = k ? index.get(k) : undefined;
    if (k && cit && !seenTurnKeys.has(k) && (await checkLive(k, cit))) {
      seenTurnKeys.add(k);
      turnSnippetParts.push(snippets.get(k) ?? '');
    }
  }
  const turnSourceText = turnSnippetParts.join('\n');

  let kept: Array<{ segment: AdmissionSegment; keys: string[] }> = [];
  const keptCitations: Array<[string, PhilV3Citation]> = [];
  let droppedUnresolved = 0;
  let droppedUnstagedAction = 0;
  let droppedNotInSource = 0;
  let keptByBlockAttribution = 0;
  let keptUncited = 0;
  const droppedMarkers: VerifyTurnDroppedMarker[] = [];
  const admitAll = isAblated('cite_or_strip');

  for (let start = 0, end = 0; start < segments.length; start = end + 1) {
    end = start;
    if (segments[start].block?.kind === 'prose') {
      const pid = segments[start].block!.id;
      while (end + 1 < segments.length && segments[end + 1].block?.id === pid) end += 1;
    }
    const group = segments.slice(start, end + 1);
    const slots: Array<{ segment: AdmissionSegment; keys: string[] } | null> = new Array(
      group.length,
    ).fill(null);
    const unmarkedIndices: number[] = [];
    const peerParts: string[] = [];

    for (let g = 0; g < group.length; g += 1) {
      const segment = group[g];
      const sentence = segment.text;
      const ownMarkers = sentence.match(MARKER_ALL_RE) ?? [];
      const canInherit =
        ownMarkers.length === 0 &&
        segment.block &&
        (segment.block.kind !== 'prose' || uncitedShape(sentence) === null);
      const inherited = canInherit ? licensedByBlock.get(segment.block!.id) : undefined;
      const markers = [...(inherited ?? ownMarkers), ...(segment.table?.markers ?? [])];
      if (
        ownMarkers.length === 0 &&
        !inherited &&
        (!preserveProse || (segment.table?.markers.length ?? 0) === 0)
      ) {
        unmarkedIndices.push(g);
        continue;
      }
      const label = preserveProse || inherited ? null : nonFactualLabel(markers);
      if (label) {
        const body = stripInlineMarkers(sentence);
        if (body) slots[g] = { segment: { ...segment, text: labelSegment(body, label) }, keys: [] };
        continue;
      }
      let allResolved = true;
      let dropReason: 'unresolved_citation' | 'unstaged_action' = 'unresolved_citation';
      let sawUserTag = false;
      const keys: string[] = [];
      const resolved: Array<[string, PhilV3Citation]> = [];
      for (const raw of markers) {
        if (preserveProse && nonFactualLabel([raw]) !== null) continue;
        const inner = raw.slice(1, -1);
        const sep = inner.indexOf(':');
        const kind = sep >= 0 ? inner.slice(0, sep).toLowerCase() : '';
        if (kind === 'action') {
          const ref = inner.slice(sep + 1).trim();
          if (!(ref.length > 0 && actionIndex.has(ref))) {
            allResolved = false;
            dropReason = 'unstaged_action';
            recordDroppedMarker(droppedMarkers, inner, 'unstaged_action');
            break;
          }
          continue;
        }
        const resolvedKey = markerToKey(inner);
        const found = resolvedKey ? index.get(resolvedKey) : undefined;
        if (kind === 'user' && !found && !hasUserSources && isUserMarker(raw)) {
          sawUserTag = true;
          continue;
        }
        const packClause = !found ? resolvePackClauseCitation(inner) : null;
        const effectiveKey = found ? (resolvedKey as string) : packClause?.key;
        const effectiveCitation = found ?? packClause?.citation;
        const live = !effectiveCitation
          ? false
          : Boolean(packClause) || (await checkLive(effectiveKey as string, effectiveCitation));
        if (!(effectiveCitation && effectiveKey && live)) {
          if (preserveProse && !found && !packClause) {
            if (!inherited) recordDroppedMarker(droppedMarkers, inner, 'not_in_index');
            continue;
          }
          allResolved = false;
          dropReason = 'unresolved_citation';
          recordDroppedMarker(droppedMarkers, inner, found ? 'not_live' : 'not_in_index');
          break;
        }
        keys.push(effectiveKey);
        resolved.push([effectiveKey, effectiveCitation]);
      }
      if (!allResolved && admitAll) {
        keptCitations.push(...resolved);
        slots[g] = {
          segment: { ...segment, text: stripInlineMarkers(sentence) },
          keys,
        };
        continue;
      }
      if (!allResolved) {
        if (dropReason === 'unstaged_action') droppedUnstagedAction += 1;
        else droppedUnresolved += 1;
        continue;
      }
      if (
        !preserveProse &&
        !sawUserTag &&
        resolved.length > 0 &&
        resolved.every(
          ([, c]) =>
            CONTENT_GROUNDED_KINDS.has(c.kind) &&
            !(c.kind === 'aggregate' && c.sourceClass === 'official'),
        )
      ) {
        const evidence = resolved.map(([k]) => snippets.get(k) ?? '').join('\n');
        const claim = stripInlineMarkers(sentence);
        const listOnly = resolved.every(
          ([, c]) => c.kind === 'aggregate' && c.read.startsWith('list_'),
        );
        const baseCount = listOnly
          ? extractFigures(claim).length -
            unsupportedFigures(claim, evidence, { allowDerived: false }).length
          : 0;
        if (
          unsupportedFigures(claim, evidence, {
            allowDerived: !listOnly || baseCount >= 2,
            turnSourceText,
          }).length > 0
        ) {
          droppedNotInSource += 1;
          for (const key of keys) recordDroppedMarker(droppedMarkers, key, 'not_in_source');
          continue;
        }
      }
      if (!preserveProse && isSampleAsTotal(stripInlineMarkers(sentence), keys, citedEvidence)) {
        droppedNotInSource += 1;
        for (const key of keys) recordDroppedMarker(droppedMarkers, key, 'sample_as_total');
        continue;
      }
      const body = stripInlineMarkers(sentence);
      keptCitations.push(...resolved);
      if (preserveProse && body.length === 0) {
        const prevSlot = slots
          .slice(0, g)
          .reverse()
          .find((s) => s !== null);
        if (prevSlot && keys.length > 0) prevSlot.keys.push(...keys);
        else if (kept.length > 0 && keys.length > 0) kept[kept.length - 1].keys.push(...keys);
        continue;
      }
      if (inherited && resolved.length > 0) keptByBlockAttribution += 1;
      if (
        sawUserTag &&
        resolved.length === 0 &&
        !preserveProse &&
        args.requireEvidence &&
        !admitAll
      ) {
        keptUncited += 1;
      }
      if (resolved.length > 0 || sawUserTag) {
        peerParts.push(body, ...resolved.map(([k]) => snippets.get(k) ?? ''));
      }
      slots[g] = { segment: { ...segment, text: body }, keys };
    }

    const peerCtx =
      group.length > 1
        ? { hasCitedPeer: peerParts.length > 0, peerText: peerParts.join('\n') }
        : undefined;
    for (const idx of unmarkedIndices) {
      const segment = group[idx];
      const sentence = segment.text;
      if (!preserveProse && args.requireEvidence && !isProductIdentity(sentence) && !admitAll) {
        if (uncitedShape(sentence, peerCtx) === null) {
          droppedUnresolved += 1;
          continue;
        }
        keptUncited += 1;
      }
      slots[idx] = { segment, keys: [] };
    }

    for (const slot of slots) if (slot) kept.push(slot);
  }

  if (!preserveProse) {
    kept = stripOrphanFramingEntries(kept, { requireCitedBody: droppedUnresolved > 0 });
  }
  const answerMax = preserveProse ? PRESERVE_PROSE_ANSWER_MAX : ASSIST_CAPS.answerMax;
  let boundedText = joinSentenceSegments(withTableHeadings(kept.map((k) => k.segment)));
  let droppedForLength = 0;
  while (boundedText.length > answerMax && kept.length > 1) {
    kept.pop();
    droppedForLength += 1;
    boundedText = joinSentenceSegments(withTableHeadings(kept.map((k) => k.segment)));
  }
  if (boundedText.length > answerMax) boundedText = boundedText.slice(0, answerMax);

  const surviving = new Map<string, PhilV3Citation>();
  const keptKeys = new Set(kept.flatMap((k) => k.keys));
  for (const [key, citation] of keptCitations) {
    if (keptKeys.has(key)) surviving.set(key, citation);
  }
  const citations = [...surviving.values()];
  return {
    text: boundedText,
    citations,
    assertedClaims: citations.length > 0 ? [GROUNDED_ANSWER_CLAIM] : [],
    dropped: {
      sentencesIn: segments.length,
      sentencesKept: kept.length,
      droppedUnresolved,
      droppedUnstagedAction,
      droppedNotInSource,
      droppedForLength,
      keptByBlockAttribution,
      keptUncited,
      stripRatio: segments.length === 0 ? 0 : (segments.length - kept.length) / segments.length,
      droppedMarkers,
    },
  };
}
