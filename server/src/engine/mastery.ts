// The ONLY place mastery changes. Deterministic rules (v3 §5 C+D Layer 1).
import type { ConceptId, Db, MasteryStatus } from '../data.js';

export type MasteryEvent = 'correct' | 'probeCorrect' | 'likelyGap' | 'confirmedGap' | 'remediationCorrect' | 'reassessCorrect';

export const statusOf = (score: number): MasteryStatus => (score >= 70 ? 'green' : score >= 40 ? 'yellow' : 'red');

export function applyMastery(db: Db, studentId: string, conceptId: ConceptId, event: MasteryEvent, evidence: string) {
  const sm = (db.mastery[studentId] ??= {});
  const cur = sm[conceptId];
  let score: number;
  switch (event) {
    case 'correct':
    case 'probeCorrect':
      score = cur ? Math.min(100, cur.score + 15) : 75;
      break;
    case 'likelyGap':
      score = cur ? Math.min(cur.score, 50) : 50;
      break;
    case 'confirmedGap':
      score = 25;
      break;
    case 'remediationCorrect':
      score = Math.min(100, (cur?.score ?? 25) + 20);
      break;
    case 'reassessCorrect':
      score = Math.max(cur?.score ?? 0, 75);
      break;
  }
  sm[conceptId] = { score, status: statusOf(score), lastEvidence: evidence, updatedAt: new Date().toISOString() };
}
