/**
 * The Gemma fine-tune's training data files, hashed from the files themselves
 * on 2026-11-02. They replace the 11/1 provenance receipts, whose dataset
 * hashes for stages 1-8 appeared in no file and whose V5 entry carried the
 * adapter's hash. The files live only on the training machine so far.
 */

export interface TrainingDataFile {
  file: string;
  stage: string;
  rows: number;
  sha256: string;
}

/** The runs' training data files, hashed from the files themselves on 2026-11-02. */
export const TRAINING_DATA_FILES: readonly TrainingDataFile[] = [
  {
    file: 'unified_v5_all_stages_sft.jsonl',
    stage: 'V5 SFT',
    rows: 1080,
    sha256: '37ee60f4a54bfc451b0da132d5cf5cf4eba6edc84195a6ae5b135ee02f340d11',
  },
  {
    file: 'unified_v5_all_stages_dpo.jsonl',
    stage: 'V5 DPO',
    rows: 1032,
    sha256: '8322b620a5653a44471203670e3704b8c2e0832bd8b398edb519cc261a6f77bd',
  },
  {
    file: 'unified_v5_grpo_prompts.jsonl',
    stage: 'V5 GRPO',
    rows: 72,
    sha256: 'f7aecf822c7ba0acdd1a7066aaa3be415b43d0ca541b186bf3a3f7b1cba6a039',
  },
  {
    file: 'expanded_sft_stages_1_4_5.jsonl',
    stage: 'V4 SFT',
    rows: 324,
    sha256: '80b5fd1c346bc8ccb0e8c12806106b1105c4a385cf108352671139569f406873',
  },
  {
    file: 'expanded_dpo_stages_2_6.jsonl',
    stage: 'V4 DPO',
    rows: 312,
    sha256: '1c1061c3069068ea33fe400b4850f03772941dae4df136b8bbb3c5e14c18b601',
  },
  {
    file: 'expanded_stage3_scout.jsonl',
    stage: 'V4 Scout',
    rows: 96,
    sha256: '6dae9647402124868516b909b6ab704ea406f697f96d1c03c2eda92132ffe879',
  },
  {
    file: 'stage7_generative_ui_sft.jsonl',
    stage: 'Stage 7 SFT',
    rows: 216,
    sha256: '72037e821478072dd8e7c76ddf6fe453f48daec472e66e8e53837d3c55eba62a',
  },
  {
    file: 'stage7_generative_ui_dpo.jsonl',
    stage: 'Stage 7 DPO',
    rows: 180,
    sha256: '0414cd7577357ca609a194fe435c3f4139c2d56dbce281af3c3889293c9e4910',
  },
  {
    file: 'stage8_onboarding_routing_sft.jsonl',
    stage: 'Stage 8 SFT',
    rows: 180,
    sha256: '42ea2249d41f74545fb57430fd7439caa7d8cc91a5ba79c08e44208f16cd7a27',
  },
  {
    file: 'stage8_onboarding_routing_dpo.jsonl',
    stage: 'Stage 8 DPO',
    rows: 180,
    sha256: '436246c9b3a977b029364ee9d0b91e7b5147c9ab69a9d26fa1600eea2d966499',
  },
];
