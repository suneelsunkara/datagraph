# Hierarchical Approach - Quick Start Guide

This guide will get you up and running with the hierarchical SQL dependency extraction pipeline in under 10 minutes.

## 📋 Prerequisites

- Python 3.8+
- Access to Databricks workspace with A10G 24GB GPU
- Ground truth training data in `phase1_training_data/data/sql_sources/`

## 🚀 Quick Start

### 1. Navigate to Hierarchical Approach Directory

```bash
cd phase1_hierarchical_approach
```

### 2. Generate Training Data (Already Done! ✅)

The training data has already been generated for all 3 stages:

```bash
# Stage 1: Object detection (412 avg tokens, 0% truncation)
ls -lh data/stage1_object_detection/

# Stage 2: Intra-file dependencies (589 avg tokens, 0% truncation)
ls -lh data/stage2_intra_file_deps/

# Stage 3: Cross-file dependencies (1245 avg tokens, 0% truncation)
ls -lh data/stage3_cross_file_deps/
```

**Data Statistics:**
- Train: 150 examples per stage
- Val: 30 examples per stage
- Test: 20 examples per stage
- Total: 200 examples per stage, 600 examples overall

### 3. Review Configuration

```bash
cat configs/hierarchical_config.yaml
```

Key settings:
- **Stage 1 & 2:** Phi-3-Mini-2B, max_seq_length=2048
- **Stage 3:** Phi-3-Small-3B, max_seq_length=2048
- **Training:** FP16, batch_size=4, learning_rate=2e-4

### 4. Train Models (Coming Soon)

```bash
# Train Stage 1: Object Detection (~2 hours)
python train_stage1_object_detection.py --config configs/hierarchical_config.yaml

# Train Stage 2: Intra-File Dependencies (~2 hours)
python train_stage2_intra_file.py --config configs/hierarchical_config.yaml

# Train Stage 3: Cross-File Dependencies (~3 hours)
python train_stage3_cross_file.py --config configs/hierarchical_config.yaml
```

### 5. Test Inference Pipeline

```bash
# Run end-to-end hierarchical inference
python inference/hierarchical_inference.py \
  --stage1-endpoint your-stage1-endpoint \
  --stage2-endpoint your-stage2-endpoint \
  --stage3-endpoint your-stage3-endpoint \
  --test-data data/stage1_object_detection/test/
```

---

## 📁 Directory Structure

```
phase1_hierarchical_approach/
├── README.md                    # Project overview
├── configs/
│   └── hierarchical_config.yaml # All training configurations
├── data_prep/
│   ├── prepare_stage1_data.py   # Generate Stage 1 data
│   ├── prepare_stage2_data.py   # Generate Stage 2 data
│   └── prepare_stage3_data.py   # Generate Stage 3 data
├── data/
│   ├── stage1_object_detection/ # Stage 1 training data ✅
│   ├── stage2_intra_file_deps/  # Stage 2 training data ✅
│   └── stage3_cross_file_deps/  # Stage 3 training data ✅
├── inference/
│   └── hierarchical_inference.py # End-to-end inference pipeline
└── models/
    ├── stage1/                   # Stage 1 model artifacts (after training)
    ├── stage2/                   # Stage 2 model artifacts (after training)
    └── stage3/                   # Stage 3 model artifacts (after training)
```

---

## 🎯 The 3-Stage Pipeline

### Stage 1: Object Detection
**Input:** Single SQL file  
**Output:** List of SQL objects (tables, views, functions, etc.)  
**Model:** Phi-3-Mini-2B (3.8B params)  
**Time:** 0.5-1s per file  

```json
{
  "objects": [
    {"id": "public.users", "type": "table", "source_file": "01_tables.sql"},
    {"id": "public.user_stats_view", "type": "view", "source_file": "02_views.sql"}
  ]
}
```

### Stage 2: Intra-File Dependencies
**Input:** SQL file + identified objects  
**Output:** Dependencies within each file  
**Model:** Phi-3-Mini-2B (3.8B params)  
**Time:** 1-1.5s per file  

```json
{
  "dependencies": [
    {
      "from": "public.user_stats_view",
      "to": "public.users",
      "type": "view_dependency"
    }
  ]
}
```

### Stage 3: Cross-File Dependencies
**Input:** Full schema + all objects + intra-file deps  
**Output:** Dependencies across files  
**Model:** Phi-3-Small-3B (7.7B params)  
**Time:** 1.5-2s per schema  

```json
{
  "dependencies": [
    {
      "from": "public.order_view",
      "to": "public.users",
      "type": "view_dependency",
      "source_file": "02_views.sql",
      "target_file": "01_tables.sql"
    }
  ]
}
```

---

## 💡 Key Commands

### Regenerate Training Data (if needed)

```bash
# Regenerate all stages
python data_prep/prepare_stage1_data.py \
  --input-dir ../phase1_training_data/data/sql_sources \
  --output-dir ./data/stage1_object_detection \
  --splits train val test

python data_prep/prepare_stage2_data.py \
  --input-dir ../phase1_training_data/data/sql_sources \
  --output-dir ./data/stage2_intra_file_deps \
  --splits train val test

python data_prep/prepare_stage3_data.py \
  --input-dir ../phase1_training_data/data/sql_sources \
  --output-dir ./data/stage3_cross_file_deps \
  --splits train val test
```

### Validate Training Data

```bash
# Check token statistics for each stage
python -c "
import json
from pathlib import Path
from transformers import AutoTokenizer

tokenizer = AutoTokenizer.from_pretrained('microsoft/Phi-3-mini-4k-instruct')

for stage in ['stage1_object_detection', 'stage2_intra_file_deps', 'stage3_cross_file_deps']:
    data_file = Path(f'data/{stage}/train/train_{stage.split(\"_\")[0]}_examples.json')
    with open(data_file) as f:
        examples = json.load(f)
    
    tokens = [len(tokenizer.encode(ex['instruction'] + ex['input'] + json.dumps(ex['output']))) for ex in examples]
    print(f'{stage}:')
    print(f'  Avg: {sum(tokens)//len(tokens)} tokens')
    print(f'  Max: {max(tokens)} tokens')
    print(f'  Truncation: {sum(1 for t in tokens if t > 2048)}/{len(tokens)} examples')
    print()
"
```

---

## 🔧 Troubleshooting

### Issue: "ModuleNotFoundError: No module named 'transformers'"

```bash
pip install transformers torch datasets accelerate
```

### Issue: "CUDA out of memory"

Reduce batch size in `hierarchical_config.yaml`:
```yaml
per_device_train_batch_size: 2  # Instead of 4
gradient_accumulation_steps: 8  # Instead of 4
```

### Issue: "Training data not found"

Regenerate the data using the commands above.

### Issue: "Model endpoints not responding"

Check Databricks Model Serving status:
```bash
# In Databricks notebook
from databricks import ModelServing
client = ModelServing()
client.get_endpoint("nel-hierarchical-stage1-object-detection")
```

---

## 📊 Expected Performance

| Metric | Monolithic | Hierarchical | Improvement |
|--------|-----------|--------------|-------------|
| Truncation | 33% | 0% | ✅ 100% |
| GPU Memory | 24GB | 16GB | ✅ 33% |
| Training Time | ~12h | ~7h | ✅ 42% |
| Inference Time | 8-10s | 3-4s | ✅ 60% |
| F1 Score | 85-90% | 92-95% | ✅ 5-10% |

---

## 📚 Further Reading

- [`ARCHITECTURE.md`](ARCHITECTURE.md) - Detailed architecture design
- [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) - Current status and roadmap
- [`../../phase1_hierarchical_approach/README.md`](../../phase1_hierarchical_approach/README.md) - Project README

---

## 🆘 Need Help?

1. Check the [Implementation Status](IMPLEMENTATION_STATUS.md) for current progress
2. Review the [Architecture Document](ARCHITECTURE.md) for design details
3. Look at data preparation scripts in `data_prep/` for examples
4. Check training configs in `configs/hierarchical_config.yaml`

---

**Quick Start Status:** ✅ Data ready, ⏳ Training scripts in progress  
**Last Updated:** October 31, 2025  
**Next Step:** Create training scripts

