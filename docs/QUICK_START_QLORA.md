# 🚀 Quick Start: QLoRA Training on g5.8xlarge

## ✅ Pre-Flight Checklist

### 1. Hardware Verified
- [x] Cluster: g5.8xlarge
- [x] GPU: NVIDIA A10G (24GB VRAM)
- [x] RAM: 128GB
- [x] ML Runtime: 14.3.x-gpu-ml-scala2.12

### 2. Files Updated
- [x] `phase1_training_data/configs/training_config.yaml` - QLoRA config added
- [x] `phase1_training_data/02_train_model.py` - QLoRA loading + CPU merge

### 3. Dependencies Ready
- [ ] Install: `bitsandbytes>=0.41.0`

---

## 🎯 3-Step Execution

### Step 1: Install Dependencies (5 min)

```python
# In Databricks notebook
%pip install bitsandbytes>=0.41.0
dbutils.library.restartPython()
```

### Step 2: Run Verification Test (2 min)

Copy and run the verification test from `QLORA_HYBRID_SOLUTION.md` section "Pre-Training Verification Test"

**Expected output:**
```
✅ ALL VERIFICATION TESTS PASSED!
🚀 Ready to start training with QLoRA!
```

### Step 3: Start Training (2-3 hours)

```python
%run ./02_train_model.py
```

---

## 📊 Monitor These Key Metrics

### During Model Loading:
```
✅ Model loaded with 4-bit quantization: ~3.50 GB  ← Should be ~3.5GB
```

### During Dataset Preparation:
```
Truncated: 0/734 (0.0%)  ← MUST be 0%!
```

### During Training:
```
GPU Memory: 14.2 GB / 24.0 GB (59% utilized)  ← Should be ~14GB
```

### During Merge:
```
Merge device: CPU (128GB available)  ← Must say CPU!
✅ Model is now a standard LlamaForCausalLM (FP16, Unity Catalog compatible)
```

---

## ⚠️ Red Flags (Stop If You See These)

### ❌ Truncation Warning:
```
WARNING: 33.4% of sequences truncated!
```
**Action:** Config not loaded. Restart Python and reload config.

### ❌ Merge on GPU:
```
Merge device: cuda:0
```
**Action:** Should be CPU! Check `trained_with_quantization` flag.

### ❌ Quantized Model in Unity Catalog:
```
Model type: PeftModelForCausalLM
```
**Action:** Should be `LlamaForCausalLM` (after merge).

---

## 🎉 Success Indicators

### ✅ Training Complete:
```
✅ Training completed successfully
✅ Final eval_loss: 0.25-0.35
✅ No NaN/Inf values detected
```

### ✅ Merge Complete:
```
✅ LoRA adapters merged successfully
✅ Model is now a standard LlamaForCausalLM (FP16, Unity Catalog compatible)
✅ Weight validation passed - no NaN or Inf values
✅ Merged model ready for Unity Catalog (FP16 precision)
```

### ✅ Unity Catalog Registration:
```
✅ Model registered to Unity Catalog
   Catalog: partner_demo_catalog
   Schema: ai_extraction_demo
   Model: codellama_7b_sql_fine_tuned
   Version: X
```

### ✅ Serving Endpoint:
```
✅ Serving endpoint created
✅ Endpoint status: READY
```

---

## 📈 Expected Final Results

```
Training Duration: 2-3 hours
Training Cost: $5-7
GPU Peak Memory: 14-16 GB (59% of 24GB)
Truncation Rate: 0.0%
Node Detection F1: 93-96%
Edge Detection F1: 90-94%
Overall F1: 90-95%
```

---

## 🆘 Quick Troubleshooting

| Issue | Solution |
|-------|----------|
| `ImportError: bitsandbytes` | `%pip install bitsandbytes>=0.41.0` |
| `Truncated: 33%` | Restart Python, verify `max_seq_length=4096` |
| `OOM during merge` | Check using CPU (`device: cpu`), not GPU |
| `Unity Catalog fails` | Verify model type is `LlamaForCausalLM`, not `PeftModel` |

---

## 📞 Need Help?

See full documentation: `QLORA_HYBRID_SOLUTION.md`

**Key sections:**
- Memory Breakdown
- Detailed Training Instructions
- Full Troubleshooting Guide
- Pre-Training Verification Test

