/**
 * Collapses the rows of a donor file into one record per human.
 *
 * The naive version groups by primary email and is wrong in the ordinary case.
 * A file carries several typed email columns, and the same person shows up
 * under different ones across years:
 *
 *   row 1   ada@home.example   ada@work.example      gift 2023
 *   row 2   ada@work.example                          gift 2024
 *   row 3   ada@home.example                          gift 2025
 *
 * Grouping by primary email makes that two donors, and no later feature can
 * repair it: giving history, lapsed-donor lists, household rollups and every
 * total are computed off the split.
 *
 * So identity is connected components over the file's IDENTIFIERS: constituent
 * IDs and emails are both nodes, a row is an edge joining every identifier it
 * carries, and one donor is one component. Union-find with path compression, so
 * the answer does not depend on how the CRM sorted the export.
 *
 * Decided 2026-09-27 (CSV import spec D2): a shared email is one person even
 * across two constituent IDs. A CRM that holds the same person twice produces
 * one donor here holding both IDs, and the donor is flagged "entered more than
 * once" so the nonprofit can fix the CRM (D3).
 *
 * A NAME NEVER JOINS ROWS. Two rows reading "J. Smith" with no email or ID are
 * far more likely to be two people than one, and a wrong merge silently moves
 * one donor's history onto another. The version before this said the same and
 * still fell back to the name when a row had no email; that fallback is gone.
 * Namesakes are flagged by the practice run (spec C3), never merged.
 */

import type { MappedContact, MappedRow } from './rowMapper';

export interface ResolvedContact {
  /** Stable id for this donor within the import. */
  key: string;
  contact: MappedContact;
  /** Every email that resolved to this donor, primary first. */
  emails: string[];
  /** Every constituent ID that resolved to this donor, first seen first. */
  constituentIds: string[];
  /** Indexes into the input rows whose gifts belong to this donor. */
  rowIndexes: number[];
}

class UnionFind {
  private parent = new Map<string, string>();

  find(node: string): string {
    const seen = this.parent.get(node);
    if (seen === undefined) {
      this.parent.set(node, node);
      return node;
    }
    if (seen === node) return node;
    const root = this.find(seen);
    this.parent.set(node, root);
    return root;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) this.parent.set(rootB, rootA);
  }
}

/**
 * Fields are filled from the first row that carries them rather than the last,
 * so an export whose later rows have blank constituent columns (common: the
 * details sit on the first gift row only) does not erase what the first row
 * supplied.
 */
function mergeContactDetail(into: MappedContact, next: MappedContact): MappedContact {
  const merged = { ...into };
  const keys = Object.keys(next) as (keyof MappedContact)[];
  for (const key of keys) {
    if (key === 'tags' || key === 'matchEmails') continue;
    if (merged[key] === null || merged[key] === undefined || merged[key] === '') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- key-wise copy across a heterogeneous record; the loop guarantees same-key same-type
      (merged as any)[key] = next[key];
    }
  }
  merged.tags = Array.from(new Set([...into.tags, ...next.tags]));
  return merged;
}

function identifiersOf(contact: MappedContact): string[] {
  const nodes = contact.matchEmails.map((email) => `email:${email}`);
  if (contact.constituent_id) nodes.unshift(`cid:${contact.constituent_id}`);
  return nodes;
}

export function resolveContacts(rows: readonly MappedRow[]): ResolvedContact[] {
  const uf = new UnionFind();

  // Pass 1: join each row to every identifier it carries. A row with none stays
  // a component of its own.
  rows.forEach((row, index) => {
    const rowNode = `row:${index}`;
    uf.find(rowNode);
    identifiersOf(row.contact).forEach((node) => uf.union(rowNode, node));
  });

  // Pass 2: fold the rows of each component into one contact.
  const byRoot = new Map<string, ResolvedContact>();
  rows.forEach((row, index) => {
    const root = uf.find(`row:${index}`);
    const cid = row.contact.constituent_id;
    const existing = byRoot.get(root);
    if (!existing) {
      byRoot.set(root, {
        key: root,
        contact: { ...row.contact, tags: [...row.contact.tags] },
        emails: [...row.contact.matchEmails],
        constituentIds: cid ? [cid] : [],
        rowIndexes: [index],
      });
      return;
    }
    existing.contact = mergeContactDetail(existing.contact, row.contact);
    for (const email of row.contact.matchEmails) {
      if (!existing.emails.includes(email)) existing.emails.push(email);
    }
    if (cid && !existing.constituentIds.includes(cid)) existing.constituentIds.push(cid);
    existing.rowIndexes.push(index);
  });

  // The primary email must be one this donor actually holds after merging.
  for (const resolved of byRoot.values()) {
    resolved.contact.matchEmails = resolved.emails;
    if (!resolved.contact.email && resolved.emails.length > 0) {
      resolved.contact.email = resolved.emails[0];
    }
  }

  return Array.from(byRoot.values());
}

export interface ImportPreview {
  giftCount: number;
  donorCount: number;
  /** Donors whose rows were joined through more than one email address. */
  mergedByEmailCount: number;
  donorsWithoutEmail: number;
  /** Donors joined from two or more constituent IDs by a shared email. */
  enteredMoreThanOnceCount: number;
  totalAmount: number;
}

/** What the org sees before committing, so an import is never a blind write. */
export function previewImport(
  rows: readonly MappedRow[],
  resolved: readonly ResolvedContact[],
): ImportPreview {
  return {
    giftCount: rows.length,
    donorCount: resolved.length,
    mergedByEmailCount: resolved.filter((r) => r.emails.length > 1).length,
    donorsWithoutEmail: resolved.filter((r) => r.emails.length === 0).length,
    enteredMoreThanOnceCount: resolved.filter((r) => r.constituentIds.length > 1).length,
    totalAmount: rows.reduce((sum, row) => sum + row.gift.amount, 0),
  };
}
