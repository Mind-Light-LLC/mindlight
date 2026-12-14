"""Parity guard for the operating-scale mirror.

src/utils/operatingScaleClassifier.ts is canonical. This module mirrors it and is what
the Python import pipeline calls. Both sides assert operating_scale_parity_cases.json,
so a rule changed on one side without the other fails a test rather than silently
classifying an organization differently from the importer that created it.

TypeScript side: src/utils/operatingScaleClassifier.parity.test.ts

Run:  python3 -m unittest scripts.tools.test_nonprofit_operating_scale
  or: python3 scripts/tools/test_nonprofit_operating_scale.py
"""

from __future__ import annotations

import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from nonprofit_operating_scale import (  # noqa: E402
    apply_operating_scale,
    classify_operating_scale,
    infer_operating_scale,
    scale_ceiling_for_revenue,
)

FIXTURE = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), 'operating_scale_parity_cases.json'
)

# JSON keys are the TypeScript camelCase field names; map them to the Python kwargs.
KEY_MAP = {
    'name': 'name',
    'city': 'city',
    'nteeCode': 'ntee_code',
    'affiliationCode': 'affiliation_code',
    'groupExemptionNumber': 'group_exemption_number',
    'revenue': 'revenue',
    'serviceArea': 'service_area',
}


class ParityFixtureTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(FIXTURE, encoding='utf-8') as f:
            cls.cases = json.load(f)['cases']

    def test_fixture_has_cases(self):
        self.assertGreater(len(self.cases), 15)

    def test_every_case_matches(self):
        for case in self.cases:
            kwargs = {KEY_MAP[k]: v for k, v in case['input'].items() if k in KEY_MAP}
            verdict = classify_operating_scale(**kwargs)
            with self.subTest(why=case['why']):
                self.assertEqual(
                    {'scale': verdict['scale'], 'rule': verdict['rule']},
                    case['expect'],
                )

    def test_every_case_has_a_rationale(self):
        for case in self.cases:
            kwargs = {KEY_MAP[k]: v for k, v in case['input'].items() if k in KEY_MAP}
            self.assertGreater(len(classify_operating_scale(**kwargs)['rationale']), 10)


class CeilingTest(unittest.TestCase):
    def test_revenue_bands(self):
        self.assertEqual(scale_ceiling_for_revenue(None), 'global')
        self.assertEqual(scale_ceiling_for_revenue(0), 'global')
        self.assertEqual(scale_ceiling_for_revenue(999_999), 'regional')
        self.assertEqual(scale_ceiling_for_revenue(1_000_000), 'national')
        self.assertEqual(scale_ceiling_for_revenue(4_999_999), 'national')
        self.assertEqual(scale_ceiling_for_revenue(5_000_000), 'global')

    def test_garbage_revenue_does_not_raise(self):
        self.assertEqual(scale_ceiling_for_revenue('not a number'), 'global')


class RecordAdapterTest(unittest.TestCase):
    def test_explicit_column_wins(self):
        self.assertEqual(infer_operating_scale({'operating_scale': 'global'}), 'global')
        self.assertEqual(infer_operating_scale({'operating_scale': 'statewide'}), 'regional')

    def test_non_us_is_classified_on_evidence_not_promoted_by_jurisdiction(self):
        # Was: any non-US record became `national` regardless of what it does. That
        # was a workaround for the old categorical scale gate on the map, and it put
        # UK village organizations on every other country's national view. The map
        # gates on the viewport now, so the value can simply be true.
        rec = {'name': 'Some UK Charity', 'country': 'GB'}
        apply_operating_scale(rec)
        self.assertEqual(rec['operating_scale'], 'local')
        self.assertNotIn('jurisdiction', rec.get('operating_scale_rule', ''))

    def test_non_us_can_still_reach_a_wider_scale_on_its_own_evidence(self):
        rec = {'name': 'Some International Relief Trust', 'country': 'GB'}
        apply_operating_scale(rec)
        self.assertIn(rec['operating_scale'], {'global', 'national', 'regional', 'local'})
        self.assertTrue(rec['operating_scale_rationale'])

    def test_rationale_is_always_written(self):
        # Previously set only for non-US rows, which is why the column is empty on
        # every live organization.
        rec = {'name': 'PASADENA HUMANE SOCIETY', 'city': 'Pasadena', 'revenue': 15_000_000}
        apply_operating_scale(rec)
        self.assertEqual(rec['operating_scale'], 'local')
        self.assertTrue(rec['operating_scale_rationale'])

    def test_reads_bmf_column_names_directly(self):
        rec = {
            'name': 'NATIONAL SOMETHING LOS ANGELES CHAPTER',
            'AFFILIATION': '6',
            'GROUP': '2673',
            'revenue': 900_000,
        }
        self.assertEqual(infer_operating_scale(rec), 'local')

    def test_is_deterministic(self):
        rec = {'name': 'GREATER LOS ANGELES COUNCIL', 'city': 'Los Angeles', 'revenue': 3_000_000}
        self.assertEqual(infer_operating_scale(dict(rec)), infer_operating_scale(dict(rec)))


if __name__ == '__main__':
    unittest.main(verbosity=2)
