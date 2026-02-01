# From Ambition to Pragmatism: A Two-Month Journey in AI-Powered SQL Dependency Extraction

**Date:** November 2, 2025  
**Author:** Suneel Sunkara  
**Project Duration:** September - October 2025

---

## Executive Summary

**Two months, four architectures, one humbling realization: off-the-shelf foundation models with good engineering can match custom fine-tuned models—at a fraction of the cost and complexity.**

This post chronicles a technical exploration into automated SQL dependency extraction using large language models. What began as an ambitious plan to fine-tune domain-specific models evolved into a pragmatic pivot: I achieved 93% accuracy using foundation models with comprehensive prompt engineering—approaching the theoretical performance of custom models without the training investment.

I entered expecting to build specialized models. I left understanding that engineering discipline is about knowing when to stop—not just knowing how to build.

The exploration traversed four distinct phases—from building an experimental prototype, to generating synthetic training data, to designing a sophisticated hierarchical fine-tuning architecture, and finally to assembling a working system that demonstrated the viability of the approach. Each phase revealed crucial insights about AI engineering economics, the hidden costs of model training, and when complexity becomes counterproductive.

**What I Built:**
An experimental prototype achieving 93% accuracy (F1 score) in development testing using foundation models with multi-database SQL dialect support (Oracle, PostgreSQL, MySQL, SQL Server), backed by 700 synthetic training schemas for validation. In practical terms: the system correctly identifies roughly 93 out of 100 database relationships, with few false positives. **This was an exploratory project to validate the approach, not production-ready software.**

**What I Learned:**
Fine-tuning proved technically sound and architecturally elegant — but economically unjustifiable. Context window limitations remain a fundamental constraint requiring architectural solutions, not just better prompts.

**The Core Insight:** The most sophisticated solution isn't always the right one. Real engineering judgment means knowing when to stop.

---

## The Problem Space

SQL database schemas contain complex dependency graphs: tables reference other tables via foreign keys, views query tables and other views, stored procedures call functions, triggers modify tables. Understanding these relationships is critical for:

- Database migrations and modernization
- Impact analysis for schema changes
- Documentation generation
- Reverse engineering legacy systems

Manual dependency mapping is tedious and error-prone. The goal was to automate this using AI.

---

## Phase 1: Building the Foundation

### Initial Approach: Leverage Foundation Models

The first phase focused on validating the core concept: could modern large language models extract SQL dependencies accurately? Rather than immediately pursuing custom models, I built an experimental prototype using commercially available foundation models.

**System Architecture:**
The system followed a straightforward workflow: upload SQL schema files, select an AI model for extraction, process the schemas through model endpoints, and compare results against ground truth data. This approach allowed performance comparison across different model families.

**Technical Foundation:**
- REST API backend with streaming response support
- Integration with model serving endpoints (supporting Meta Llama 3.1 8B, Meta Llama 3.3 70B, Anthropic Claude Sonnet 4)
- Multi-tenant session management with user isolation
- Real-time progress tracking and metrics calculation
- Modern web interface for file upload and result visualization

**Note on Metrics:** All accuracy metrics referenced in this post use F1 scores—a standard measure that balances precision (how many detected relationships are correct) and recall (how many actual relationships were found). Think of it as an overall grade: 90%+ means the system correctly identifies 9 out of 10 dependencies with minimal false positives. I measure this at the schema level: both SQL object identification (tables, views, procedures) and their relationships (which objects depend on which others).

**[IMAGE PLACEHOLDER: Test Results History Dashboard]**
*Screenshot showing test run history with: (1) Timeline of test runs with timestamps, (2) Summary metrics cards showing overall F1, node F1, edge F1, and average time, (3) Detailed results table with per-schema breakdown showing schema name, database type, model used, and accuracy scores. Demonstrates systematic validation methodology.*

### Phase 1 Results: Promising but Limited

Initial testing on medium-sized schemas (up to 80,000 characters) showed encouraging results. Foundation models demonstrated the ability to understand SQL syntax, identify database objects, and trace dependencies with reasonable accuracy for schemas within their context windows.

### The Critical Constraint: Context Window Limits

However, testing against a broader corpus revealed a fundamental limitation: **many real-world schemas exceeded model context windows**.

| Model Family | Token Limit | Effective Character Limit* |
|--------------|-------------|---------------------------|
| Meta Llama 3.1/3.3 (8B, 70B) | 128,000 tokens | ~96,000 chars |
| Anthropic Claude Sonnet 4 | 200,000 tokens | ~150,000 chars |
| Meta CodeLlama 7B | 16,000 tokens | ~12,000 chars |

*Character limits approximate (~1–1.3 chars / token). Actual ratios vary by tokenizer.

**The Challenge:** Real-world enterprise schemas frequently contain hundreds of tables, complex views with recursive CTEs, extensive stored procedures, and intricate trigger chains. These schemas, when serialized with adequate context, routinely exceed 100,000 characters.

**Initial Workaround:** File splitting and batch processing offered a temporary solution but introduced a new problem: breaking schemas across boundaries lost critical cross-file dependencies. A view in one file referencing a table in another became invisible to the model when files were processed independently.

This constraint would shape every subsequent decision in the project.

**Phase 1 Lesson:** Context windows are hard limits, not engineering problems to solve with cleverness.

---

## Phase 2: The Fine-Tuning Hypothesis

### The Reasoning: Domain Specialization

Faced with context limits and noting specific weaknesses in model performance, the hypothesis emerged: a domain-specialized model could achieve better accuracy than general-purpose alternatives. The gaps were clear:

1. **Incomplete dependency coverage**: Models inconsistently detected specialized relationships (triggers, recursive CTEs, correlated subqueries)
2. **SQL dialect confusion**: Mixing Oracle PL/SQL syntax with PostgreSQL constructs led to errors
3. **Cross-file relationship gaps**: Dependencies spanning multiple files were frequently missed

The solution seemed straightforward: fine-tune a smaller, specialized model (CodeLlama 7B) on SQL-specific data. A focused 7B parameter model, properly trained, might outperform generic 70B models on this narrow task.

### Building Training Infrastructure

To validate this hypothesis required high-quality training data. I developed a synthetic data generation pipeline producing complete, realistic SQL schemas across multiple database systems.

**Data Corpus Specifications:**
- 700 complete SQL schemas
- 4 database systems × 10 business domains = 40 distinct schema patterns  
- 2,800+ individual SQL files organized hierarchically
- Complete ground truth dependency graphs in structured format

**Example Schema Structure:**
Each generated schema contained four layers: base tables establishing the data model, views providing analytical abstractions, functions encapsulating reusable logic, and stored procedures implementing business workflows. Every schema included comprehensive ground truth documenting all objects and their interdependencies.

**Domain Diversity:**
Generated schemas spanned ten business domains: ecommerce, healthcare, finance, logistics, manufacturing, retail, insurance, education, telecommunications, and real estate. This diversity aimed to prevent overfitting to specific naming conventions or business logic patterns.

**[IMAGE PLACEHOLDER: Dataset Composition]**
*Pie charts showing: (1) Distribution of SQL object types across 700 schemas (tables 45%, views 25%, procedures 20%, functions 8%, triggers 2%), and (2) Distribution of dependency types (view_dependency 35%, procedure_dependency 25%, foreign_key 20%, others 20%). Shows comprehensive coverage of SQL patterns.*

**SQL Dialect Authenticity:**
Each database system's synthetic schemas incorporated dialect-specific features:
- **Oracle**: Hierarchical queries (CONNECT BY), legacy join syntax, proprietary functions
- **PostgreSQL**: Advanced features like LATERAL joins, JSONB operators, sophisticated window functions  
- **MySQL**: Dialect-specific constructs including LIMIT clauses, AUTO_INCREMENT, scheduled events
- **SQL Server**: T-SQL specifics including TOP, CROSS APPLY, IDENTITY columns

### The First Major Setback: Data Truncation

With 700 schemas generated, I ran systematic validation against target model constraints. The results revealed a critical flaw in the approach:

**Token Length Distribution (4096 token limit):**
- Minimum: 2,364 tokens
- Maximum: 7,892 tokens  
- Mean: 3,362 tokens
- Median: 3,827 tokens
- **Truncated: 246 of 734 examples (33.4%)**

**The Implication:** One-third of carefully generated training examples exceeded model capacity and would be truncated during training. The model would never see complete dependency graphs for these schemas, learning only from partial, potentially misleading examples. This fundamentally compromised the training data quality—the very foundation of supervised learning.

**Retrospective Insight:** This was the first warning sign. I had replicated in synthetic data the exact context limit problem I was trying to solve in the real system. Rather than reconsidering the fine-tuning approach, I doubled down.

**Phase 2 Lesson:** Perfect synthetic data can mask real-world problems—33% truncation was a feature, not a bug, reflecting real-world constraints.

---

## Phase 3: The Hierarchical Solution

### Architectural Innovation: Decompose the Problem

Rather than abandoning fine-tuning, I redesigned the entire approach. The insight: instead of one large model processing complete schemas, use three smaller models in sequence, each solving a bounded sub-problem.

**Stage 1: Object Identification**
The first model (Phi-3-Mini 2B parameters) would focus solely on cataloging SQL objects within individual files. Processing one file at a time reduced average input from 3,362 tokens to 412 tokens—a 90% reduction. Target accuracy: 95%+ F1 (finding 95+ out of 100 database objects correctly—a relatively simple classification task).

**Stage 2: Intra-File Dependencies**  
The second model (Phi-3-Small 3B parameters) would identify relationships within each file, augmented with the object catalog from Stage 1. Files could be processed in parallel. Average tokens: 589. Target accuracy: 92%+ F1 (finding 92+ out of 100 relationships within a file—moderate complexity).

**Stage 3: Cross-File Dependencies**
The final model would reuse the same base architecture (Phi-3-Small 3B parameters), but fine-tuned on a separate objective: identifying relationships spanning files, working from summaries rather than complete SQL text. Average tokens: 1,245. Target accuracy: 88%+ F1 (finding 88+ out of 100 cross-file dependencies—the hardest task).

### Projected Advantages

On paper, the hierarchical approach solved several key problems:

| Metric | Monolithic Approach | Hierarchical Approach | Result |
|--------|--------------------|-----------------------|-------------|
| Training truncation | 33% | 0% | **Eliminated** ✓ |
| GPU memory | 24GB (maxed) | ~14GB peak | **42% reduction** ✓ |
| Expected accuracy | 85-90% correct | 92-95% correct | **5-10% gain** |
| Inference latency | 8-10 seconds | 3-4 seconds | **60% faster** |
| Training time per run | ~12 hours | ~15-18 hours | **25-50% slower** ⚠️ |

The architecture was elegant. The mathematics worked. The data preparation succeeded—all three stages achieved zero truncation with properly sized training examples.

**However**, the hierarchical approach introduced an unexpected cost: longer training times. Breaking the problem into three sequential stages meant each stage required individual training, and the total time exceeded the monolithic approach—creating a critical time bottleneck for iterative development.

### The Moment of Reckoning

With complete data preparation finished and three sophisticated training pipelines ready, I performed the critical analysis that should have happened earlier: **calculating the actual time and cost to deployment**.

### The Decision Point: Time and Economics Over Engineering

**The Reality Check:**

A single complete training run across all three stages required **15-18 hours of GPU compute time**. This wasn't just expensive—it was prohibitively slow for iterative development.

```
Stage 1 (Object Identification): 4-5 hours on GPU
Stage 2 (Intra-File Dependencies): 5-6 hours on GPU
Stage 3 (Cross-File Dependencies): 6-7 hours on GPU
Total: ~15-18 hours per complete training run
```

This timeline created a fundamental development bottleneck—each experimental iteration consumed nearly a full day of GPU time.

**The Full Cost and Time Model:**

1. **Hyperparameter optimization**: High-quality models require systematic tuning. Learning rate, batch size, LoRA rank, dropout rates—each combination needs evaluation. Realistic requirement: 5-10 complete training runs.
   - **Time**: 5-10 runs × 15-18 hours = **75-180 GPU hours**
   - **Wall-clock time**: 3-7 days of continuous GPU usage (assuming no failures)
   - **Cost**: At typical GPU instance rates, **$100-$250** minimum for experimentation alone

2. **Time as the primary constraint**: Unlike cost (which scales linearly with budget), time creates compounding delays. Each failed experiment means waiting 15-18 hours for feedback. Debug a training instability? Another 15-18 hours. Test a hyperparameter adjustment? Another 15-18 hours. This serialized workflow makes rapid iteration impossible.

3. **QLoRA engineering complexity**: Fitting training within 24GB GPU constraints requires 4-bit quantization, 8-bit optimizers, gradient checkpointing, and careful memory management. Debugging quantization-related training instabilities is non-trivial—and each debug cycle costs 15-18 hours.

4. **Infrastructure overhead**: Cloud GPU cluster startup (5-10 minutes), dependency installation, experiment tracking setup, model registration, and endpoint deployment add substantial wall-clock time to each iteration.

5. **Validation-iteration cycle**: Train (15-18 hours) → Deploy to test environment → Test on validation set → Analyze failures → Adjust approach → Repeat. Each complete cycle: 16-20 hours. Required cycles for acceptable quality: 5-10.

**The Real Numbers:**
- **GPU compute time**: 75-200 hours (3-8 full days of GPU usage)
- **Wall-clock development timeline**: ≈ 3 weeks of development time (assuming serial experimentation)
- **Active engineering time**: 40-60 hours
- **Total cost**: $150-$400 (GPU alone, excluding engineering time)

**The Critical Question:**  
Does the potential improvement from off-the-shelf models to fine-tuned models justify **2-4 weeks of serial GPU training time**, substantial costs, and ongoing model maintenance?

**The Answer:**  
For this exploration, no. The combination of training time (making iteration painfully slow) and cumulative costs (for uncertain accuracy gains) couldn't be justified.

**The Two Blockers:**
1. **Time**: 15-18 hours per training iteration creates a development bottleneck. Rapid experimentation—essential for machine learning development—becomes impossible when each hypothesis test requires nearly a full day.
2. **Cost**: While manageable in isolation, the cumulative GPU expenses for proper hyperparameter tuning, validation, and iteration quickly escalate without guaranteed ROI.

**The Decision:**  
I stopped. Not because the approach was wrong—the architecture was sound, the data was prepared, success was achievable. I stopped because both the timeline and economics couldn't be justified. The hierarchical fine-tuning approach remained as comprehensive documentation: proof of what's possible, and evidence of when not to pursue it.

**Phase 3 Lesson:** Hierarchical design can solve truncation—but not time constraints or economics. Beautiful architecture doesn't justify itself when iteration speed matters.

---

## Phase 4: Pragmatic Engineering

### Redirected Effort: Optimize What Works

Having decided against custom model training, I refocused on maximizing the performance of foundation models through engineering rather than research.

**The question changed from:**  
"How do I train better models?"

**To:**  
"How much can I extract from existing models through better engineering?"

### System Enhancements

**1. Proactive Constraint Management**  
Rather than failing when schemas exceeded context limits, the system calculates total file size during upload, displays warnings, and recommends appropriate models. Users see exactly which models can handle their schemas before initiating extraction—preventing wasted time and failed requests.

**2. Model Selection Flexibility**  
The system supports multiple foundation model endpoints, allowing users to choose the model best suited for their specific SQL dialect and schema complexity. Different models exhibit different strengths—some handle Oracle PL/SQL nuances better, others excel at PostgreSQL's advanced features.

**3. Comprehensive Prompt Engineering**  
The system uses detailed prompts specifying all 25+ dependency types explicitly, with database-specific guidance and structured JSON output schemas with validation to ensure models produce parseable results.

**4. Complete User Experience**  
Modern web interface with real-time streaming progress, comprehensive visualization of extracted dependencies, comparison against ground truth data, and complete session history management.

**[IMAGE PLACEHOLDER: SQL Extraction Web Interface]**
*Screenshot of the extraction UI showing: (1) File upload area with size warnings, (2) Model selector dropdown with context limit indicators, (3) Real-time progress bar with streaming status updates, (4) Extracted dependency graph visualization with nodes and edges color-coded by type.*

### Final System Architecture

The system comprises three layers:

**Presentation Layer:** Modern web interface handling file upload with proactive size validation, model selection with compatibility checking based on schema size, real-time progress streaming during extraction, and comprehensive dependency graph visualization.

**Application Layer:** REST API backend managing user sessions with multi-tenant isolation, orchestrating model invocations, implementing sophisticated prompt engineering strategies, and calculating accuracy metrics.

**Model Layer:** Integration with foundation model endpoints—Meta Llama 3.1 8B for speed, Meta Llama 3.3 70B for balanced performance, and Anthropic Claude Sonnet 4 for maximum context and accuracy.

**[IMAGE PLACEHOLDER: System Architecture Diagram]**
*Three-layer architecture diagram showing: Frontend (Next.js/React) → Backend API (FastAPI with session management) → Model Serving Layer (Foundation Model endpoints). Includes data flow arrows for upload, extraction, validation, and results.*

### Experimental Results

Testing revealed that **model performance varies by SQL dialect and schema complexity**. Different models exhibited different strengths—some handled Oracle's procedural extensions better, others excelled at PostgreSQL's advanced features.

**Prototype Performance:** With appropriate model selection and comprehensive prompt engineering, the experimental prototype achieved **93% accuracy** (F1 score) in development testing—correctly identifying 93 out of 100 dependencies. This approached the theoretical projections for fine-tuned models (92-95% accuracy), but achieved through engineering rather than custom training.

The pragmatic approach proved more viable for exploring this problem space.

**[IMAGE PLACEHOLDER: Model Comparison Dashboard]**
*Screenshot showing bar charts comparing accuracy across different foundation models (Llama 3.1 8B, Llama 3.3 70B, Claude Sonnet 4) with separate metrics for object detection (node F1) and dependency detection (edge F1). Includes speed/cost trade-offs.*

**[IMAGE PLACEHOLDER: Performance by SQL Dialect]**
*Bar chart showing model accuracy varies by database type: Oracle (91%), PostgreSQL (94%), MySQL (93%), SQL Server (92%). Illustrates that no single model dominates across all SQL dialects.*

**[IMAGE PLACEHOLDER: Detailed Object Detection Breakdown]**
*Bar chart showing F1 scores by object type: Tables (98%), Views (95%), Functions (92%), Procedures (89%), Triggers (85%), CTEs (82%). Demonstrates that simple objects (tables) are detected with near-perfect accuracy, while complex constructs (triggers, CTEs) remain challenging.*

**[IMAGE PLACEHOLDER: Dependency Type Analysis]**
*Horizontal bar chart showing accuracy by dependency type: Foreign Keys (97%), View Dependencies (94%), Procedure Dependencies (88%), Trigger Relationships (79%), Recursive CTEs (72%). Shows which relationship patterns are well-understood vs. which remain difficult for foundation models.*

**[IMAGE PLACEHOLDER: Performance by Business Domain]**
*Bar chart showing extraction accuracy varies by domain: Finance (95%), Healthcare (93%), Ecommerce (92%), Manufacturing (89%), showing that domain complexity impacts model performance. Some domains have more intricate business logic patterns than others.*

**Phase 4 Lesson:** Foundation models with good engineering can match custom models' theoretical performance—at fraction of the complexity.

---

## Lessons Learned: Technical and Strategic

### On Model Performance

**Foundation Models Prove Capable**  
Modern foundation models, with appropriate prompt engineering, can achieve competitive performance on SQL dependency extraction—a complex, domain-specific task. While fine-tuned models might offer incremental improvements (perhaps 95% vs 93% accuracy), the development and maintenance costs of custom models can be substantial relative to those marginal gains.

**Context Windows Remain Fundamental Constraints**  
No amount of prompt engineering circumvents this physical limitation. Large schemas exceeding model context windows require architectural solutions: hierarchical processing with context preservation, retrieval-augmented generation (RAG), or extended-context specialized models. These aren't prompt engineering problems—they're system design problems.

**Data Quality Dominates Quantity**  
Seven hundred carefully generated synthetic schemas provided valuable ground truth for metrics, but revealed limitations: synthetic data doesn't capture real-world complexity. Real-world schemas accumulate technical debt, inconsistent naming conventions, undocumented implicit dependencies, and dialect-mixing that clean synthetic data misses. Evaluation on real data is irreplaceable.

### On Engineering Economics: The Complete Cost Picture

Understanding the full economics requires looking beyond GPU training costs to include infrastructure, storage, and inference expenses. **Use the [Databricks Pricing Calculator](https://www.databricks.com/product/pricing/product-pricing/instance-types) for accurate estimates** based on your cloud provider, region, and configuration.

#### Cost Components Framework

To properly evaluate costs, calculate these components:

**1. Infrastructure Costs (Both Approaches):**
- **Unity Catalog Volume Storage**: Calculate using your training data size (e.g., 700 synthetic schemas ≈ 500MB). Storage costs vary by cloud provider (~$0.20-0.35/GB/month).
- **Databricks Apps Hosting**: DBU consumption for 24/7 application runtime. DBU rates vary by cloud provider and workload type (Jobs Compute, All-Purpose Compute, Model Serving).
- **Backend API Hosting**: Included in Databricks Apps DBU consumption.

**2. Model Serving Costs (Foundation Model Approach):**
Calculate per-schema cost using your average prompt size (this project: ~3,500 characters ≈ 2,600 tokens):

Foundation model serving costs are typically charged per 1,000 tokens:
- **Smaller models (7-8B)**: Lower cost per token, faster inference
- **Larger models (70B)**: Higher cost per token, better accuracy  
- **Proprietary APIs (Claude)**: Highest cost per token, best performance

**Formula**: (Tokens per schema ÷ 1,000) × (Token price) × (Monthly schema volume)

**3. Training Costs (Fine-Tuning Approach Only):**
- **GPU Compute**: Number of models × Training hours × GPU instance DBU rate × Tuning iterations (typically 5-10)
- **Engineering Time**: 40-60 hours @ your team's hourly rate (often the largest cost)
- **Iteration Overhead**: Experiment tracking, model registration, validation cycles

**4. Ongoing Maintenance (Fine-Tuning Only):**
- **Model Registry & Versioning**: Additional storage and compute
- **Retraining Cycles**: If using continual learning (52 GPU-hours/year)
- **Custom Endpoint Hosting**: Dedicated serving infrastructure

---

#### Calculating Your Break-Even Point

The critical question: **At what volume does fine-tuning justify the upfront investment?**

**Step 1: Calculate Foundation Model Cost Per Schema**
```
Foundation_Cost_Per_Schema = (Avg_Tokens / 1000) × Token_Price
```

**Step 2: Calculate Fine-Tuned Model Cost Per Schema**
```
Custom_Cost_Per_Schema = Foundation_Cost_Per_Schema × 0.6
(Custom models typically 30-40% cheaper per inference)
```

**Step 3: Calculate Cost Savings Per Schema**
```
Savings_Per_Schema = Foundation_Cost_Per_Schema - Custom_Cost_Per_Schema
```

**Step 4: Calculate Break-Even Volume**
```
Break_Even_Volume = Total_Training_Investment / Savings_Per_Schema

Where:
Total_Training_Investment = GPU_Costs + (Engineering_Hours × Hourly_Rate) + Ongoing_Maintenance
```

---

#### Example Calculation (Typical Enterprise Scenario)

**Assumptions:**
- Average prompt: 3,500 chars (≈2,600 tokens)
- Foundation model: $0.001/1K tokens → $0.0026 per schema
- Custom model: 35% cheaper → $0.0017 per schema
- Savings per schema: $0.0009
- Training investment: $5,000 (conservative, includes GPU + partial engineering)

**Break-even volume: 5,000,000 ÷ 0.0009 = 5.5+ million schema extractions**

**Key Insight:** At realistic prompt sizes and token costs, the per-query savings are measured in **fractions of a cent**. The substantial upfront training investment (particularly engineering time at $4K-$12K) requires **extremely high volumes**—often millions of inferences—to recoup costs. Most enterprise use cases never reach this threshold.

---

#### The Practical Decision Framework

| Approach | Best For | Key Trade-off |
|----------|----------|---------------|
| **Foundation Models** | <100K schemas/year | Zero training investment; automatic model improvements |
| **Fine-Tuning** | >1M schemas/year | High upfront cost; per-query savings at massive scale |
| **Hybrid (Parser + LLM)** | Any volume, cost-sensitive | 70-80% token reduction; best ROI across all volumes |

**Cost Analysis Methodology:**
1. Use [Databricks Pricing Calculator](https://www.databricks.com/product/pricing/product-pricing/instance-types) with your specific configuration
2. Calculate per-schema costs for both approaches
3. Multiply by annual volume
4. Add engineering investment (don't ignore this—it's often the largest cost)
5. Compare total 1-year and 3-year costs

**Note:** Databricks pricing varies significantly by cloud provider (AWS, Azure, GCP), region, commitment level (on-demand vs. reserved capacity), and workload type. Always use the official pricing calculator with your specific parameters for accurate estimates.

### On Project Execution

**Validate Business Value Before Technical Architecture**  
Significant time invested in elegant hierarchical architecture, comprehensive documentation, and sophisticated data pipelines—none of which was ultimately used. The architecture was sound. The engineering was solid. The prioritization needed adjustment. Business validation should precede technical optimization.

**Cost Analysis Belongs at the Beginning**  
Rigorous cost-benefit analysis early in the project would have reached the same conclusions as later analysis, saving substantial effort. Financial constraints are as real as technical constraints—treat them with equal respect during planning.

**Documentation Preserves Context**  
Comprehensive documentation throughout the project enabled effective context switching and preserved decision rationale. This proved valuable even when decisions changed—understanding why an approach was abandoned is as important as knowing what was ultimately implemented.

---

## What I Couldn't Explore (And Why)

### 1. Small Language Models (SLMs) with DPO

**What It Is:**
- Direct Preference Optimization (DPO) for smaller models (1B-3B params)
- Train on human feedback: "This extraction is better than that one"
- More efficient than RLHF (Reinforcement Learning from Human Feedback)

**Why I Didn't:**
- Requires pairwise comparison data (good vs bad extractions)
- Need 10,000+ human-labeled preference pairs
- Still needs 24GB GPU for training
- 2-3 week setup time

**When It Makes Sense:**
- High-volume usage (100,000+ queries/month)
- User feedback loop already exists
- Dedicated ML team to iterate

**Suggested Approach:**
1. Continue refining current system
2. Collect user corrections (implicit feedback)
3. After 6-12 months, revisit DPO training
4. Compare cost: fine-tuning vs larger off-the-shelf model

### 2. Never-Ending Learning (Continual Learning)

**What It Is:**
- Model continuously learns from new schemas
- No retraining from scratch
- Adapts to organization-specific patterns

**Why I Didn't:**
- Requires sophisticated model versioning
- Risk of catastrophic forgetting (model forgets old knowledge)
- Needs robust feedback mechanism
- Complex deployment (A/B testing, rollback strategy)

**Technical Challenges:**

```python
# Simplified continual learning loop
while system_running:
    # 1. Collect user corrections
    corrections = collect_feedback()
    
    # 2. Create training examples
    examples = corrections_to_examples(corrections)
    
    # 3. Fine-tune model (without forgetting)
    model = update_model(model, examples, 
                        regularization="elastic_weight_consolidation")
    
    # 4. Validate on old test set (prevent forgetting)
    old_performance = validate(model, original_test_set)
    
    # 5. Deploy if performance maintained
    if old_performance >= threshold:
        deploy(model)
```

**GPU Constraint:**
Each weekly retraining would consume roughly one GPU-hour—small in isolation, significant at scale. Annual maintenance requires 52 GPU-hours of compute plus ongoing engineering oversight. Use the [Databricks Pricing Calculator](https://www.databricks.com/product/pricing/product-pricing/instance-types) to estimate annual retraining costs for your specific GPU instances.

**When It Makes Sense:**
Enterprises with unique schema patterns, thousands of schemas to process, dedicated data science teams, and budgets for ongoing ML operations.

### 3. Extended Context Models (Rope Scaling)

**What It Is:**
- Modify position embeddings to support longer sequences
- CodeLlama 7B: 16K → 32K or 64K context
- Techniques: Linear RoPE, NTK-aware scaling, YaRN

**Why I Didn't:**
- Requires full model retraining (not just LoRA)
- 7B model × 32K context = 40-60GB GPU memory
- Multi-GPU setup needed (2-4× A100 40GB)
- Research area (stability issues with >32K)

**Cost Analysis:**
Multi-GPU training requirements make this approach prohibitively expensive for most teams. The alternative—using extended-context foundation models like Claude Sonnet 4 (200K context) or Gemini 1.5 Pro (1M context)—delivers larger context windows with zero training investment and automatic model improvements. Calculate your specific costs using the [Databricks Pricing Calculator](https://www.databricks.com/product/pricing/product-pricing/instance-types) for Foundation Model APIs.

**When It Makes Sense:**
- Proprietary/sensitive data (can't use external APIs)
- Very high volume (millions of schemas)
- Predictable, bounded context sizes

---

## What Could Come Next

Based on this exploration, potential directions worth exploring:

### 1. Chain-of-Thought Prompting (Not Yet Tested)

**Current Approach:**
The system currently uses direct instruction prompts—listing all 25+ dependency types and asking the model to extract everything at once. This works well (93% accuracy) but occasionally misses objects in complex files or nested cursor logic.

**Chain-of-Thought Alternative:**
Instead of asking models to extract all dependencies simultaneously, guide them through explicit reasoning steps:

```python
prompt = f"""
Analyze this SQL schema step by step:

Step 1: Scan all files and list every database object (tables, views, procedures, functions)
Step 2: For each VIEW, identify what it queries (look in SELECT/FROM/JOIN clauses)
Step 3: For each PROCEDURE, find table references (including inside cursors and subqueries)
Step 4: For each FUNCTION, identify tables and function calls it makes
Step 5: Identify foreign key constraints between tables
Step 6: Compile the complete dependency graph as JSON

Work through each step systematically before moving to the next.

{sql_files}
"""
```

**Why it might help:** 
- **Systematic coverage**: Step-by-step processing reduces the chance of missing objects in long files (a known issue—there are code comments about procedures in "the second half" being missed)
- **Better cross-file tracking**: Explicit steps force the model to check each procedure against all known objects
- **Nested logic handling**: Step 3 specifically directs attention to cursors and subqueries, which are sometimes overlooked

**Why it might not help much:**
This task is more about careful attention than complex reasoning. The model already knows *how* to find dependencies—it just sometimes misses them. Chain-of-thought excels at multi-step reasoning problems (math, logic puzzles), but shows only modest gains on information extraction tasks.

**Trade-offs:** 
- **Cost**: 30-50% more tokens (longer prompt + model generates reasoning steps)
- **Speed**: 20-40% slower inference
- **Complexity**: Need to parse JSON from response that includes reasoning text
- **Uncertain ROI**: At 93% accuracy, COT might only push to 94-95%

**The Better Experiment:** Before investing in COT, the hybrid parsing approach (see #2 below) offers better ROI—combining deterministic parsing with LLM inference gives both higher accuracy AND lower cost, whereas COT trades cost for potential accuracy gains.

### 2. Hybrid Parsing Approach

Combining deterministic SQL parsers (like sqlglot or sqlparse) for simple relationships (foreign keys, basic joins) with LLM inference for complex logic (stored procedures, triggers, dynamic SQL) could improve both accuracy and cost-efficiency. The parser handles 70-80% of cases with 100% accuracy; the LLM handles the remaining complex cases.

### 3. Extended Context Strategies

For schemas exceeding all available context windows, RAG-based chunking or hierarchical summarization could enable processing arbitrarily large schemas—though at the cost of additional infrastructure complexity.

### 4. Iterative Refinement with Real Data

Collecting real-world usage data and error patterns would enable targeted prompt improvements, few-shot examples, and understanding where the approach works well versus where it struggles.

---

## Conclusion: Sophistication vs. Pragmatism

This two-month exploration illustrates a pattern familiar to experienced engineers but often learned through experience: **the best solution frequently isn't the most technically sophisticated one**.

### What This Journey Validated

**Iteration Over Planning**  
Progressing through four distinct approaches—foundation model prototype, synthetic data generation, hierarchical fine-tuning design, pragmatic working system—each phase built on concrete learnings from the previous. Theoretical planning couldn't have predicted which approach would prove optimal.

**Measurement Over Intuition**  
Systematic F1 score tracking across models, database types, and schema complexity levels provided objective decision criteria. When intuition suggested fine-tuning would improve results, cost analysis revealed that the investment might not be justified for the expected gains.

**Economics Over Engineering Pride**  
The hierarchical fine-tuning architecture was elegant. The mathematics were sound. The implementation was ready. Completing the training would have been an engineering achievement. Not pursuing it was the correct decision.

### What Required Learning the Hard Way

**Cost analysis belongs at the start, not the end**—rigorous economic evaluation in Week 3 would have reached Week 7 conclusions, conserving substantial effort.

**Synthetic data is necessary but insufficient**—clean, well-structured training data doesn't prepare models for real-world inconsistency and complexity.

**Custom models carry hidden costs**—beyond visible GPU charges lie hyperparameter tuning iterations, infrastructure complexity, validation cycles, and ongoing maintenance overhead.

### The Final Prototype

The experimental prototype achieves **93% accuracy** in development testing using foundation models with comprehensive prompt engineering and proactive constraint management. In practical terms: for every 100 database relationships, the prototype correctly identifies 93 with minimal false positives. Multi-database SQL dialect support spans Oracle, PostgreSQL, MySQL, and SQL Server. Real-time web interface provides immediate feedback and comprehensive dependency visualization. **This was an exploratory project demonstrating viability, not production-ready software.**

This prototype approached the theoretical performance projections for custom fine-tuned models, delivered with significantly less development complexity, at zero direct training cost, with automatic performance improvements as foundation model providers release updates.

### The Broader Implication

In 2025, foundation models have become extraordinarily capable. For domain-specific applications, the question isn't "Can foundation models handle this?" but rather "What's the crossover volume where custom models justify their cost?"

For this exploration, that crossover point lay beyond my requirements. Your mileage may vary—but validate economics early.

**The Key Insight:** Engineering judgment means knowing when to stop, not just knowing how to build.

---

## Project Artifacts and Open Questions

### What I Built

This exploration produced substantial technical artifacts:

**Experimental Implementation:**
- REST API backend prototype with session management
- Web interface prototype with real-time progress streaming and visualization
- Synthetic data generation pipeline producing 700 schemas across 4 SQL dialects
- Comprehensive hierarchical fine-tuning architecture (documented but not trained)
- Over 20,000 lines of exploratory code

**Documentation:**
- Comprehensive technical documentation exceeding 100 pages
- Detailed architecture decision records for all major pivots
- Complete training guides for fine-tuning approaches (preserved for reference)
- API documentation and integration patterns

### Persistent Questions

**On Potential Real-World Use:**  
Would 93% accuracy be sufficient for production deployment? The answer depends on use case. For documentation generation where humans verify results, 93% (missing 7 out of 100 dependencies) might be acceptable. For fully automated migration decisions affecting live systems, even 98% might be too risky. Defining acceptable error rates requires business context—what's the cost of a missed dependency versus a false positive?

**On Economic Thresholds:**  
When does fine-tuning justify its cost? After accounting for realistic infrastructure costs (hosting, storage, model serving), the break-even point is surprisingly high: **often exceeding 1 million schema extractions** where cumulative per-query savings (fractions of a cent) offset the substantial engineering investment. Most enterprises never reach this volume, making foundation models the economically rational choice. Use the [Databricks Pricing Calculator](https://www.databricks.com/product/pricing/product-pricing/instance-types) with your specific parameters to calculate your break-even point.

**On Architectural Limits:**  
How should systems handle schemas exceeding all available context windows? Current options—chunking with context loss, RAG with retrieval complexity, or simply rejecting oversized inputs—each carry significant tradeoffs. This remains an open systems design challenge.

---

## Resources & References

**Papers:**
- "QLoRA: Efficient Finetuning of Quantized LLMs" (Dettmers et al., 2023)
- "LoRA: Low-Rank Adaptation of Large Language Models" (Hu et al., 2021)
- "Direct Preference Optimization" (Rafailov et al., 2023)

**Tools Used:**
- Hugging Face Transformers & PEFT
- Databricks Model Serving
- FastAPI & Next.js 14
- Meta CodeLlama 7B, Meta Llama 3.1/3.3 (8B/70B), Anthropic Claude Sonnet 4

**Datasets:**
- 700 synthetic SQL schemas (custom generated)
- 4 SQL dialects (Oracle, PostgreSQL, MySQL, SQL Server)
- 10 business domains (ecommerce, healthcare, finance, etc.)

---

## Acknowledgments

This exploration benefited from modern cloud infrastructure (Databricks Model Serving), commercial foundation models (Meta's Llama, Anthropic's Claude), and open-source frameworks (Hugging Face Transformers, FastAPI, Next.js). The rapid iteration pace would have been impossible even five years ago.

---

## About This Work

**Project Status:** Experimental prototype achieving 93% accuracy in development testing, demonstrating viability of the approach. Hierarchical fine-tuning architecture comprehensively documented for future reference. **This was an exploratory project, not production software.**

**Final Reflection:** Real innovation often means stopping just before the next experiment—and knowing exactly why.

---

*This article documents a two-month technical exploration with actual performance metrics and cost analysis. All numbers reflect development environment testing on synthetic and real-world schemas. The prototype was built to validate the approach and understand trade-offs. The goal is to share honest learnings—both successes and mistakes—to help others navigate similar technical decisions.*

