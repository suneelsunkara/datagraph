# BEAVER Framework Implementation for DataGraph AI

## Overview

This document outlines how to integrate the **BEAVER** (Branch-and-Bound LLM Verifier) framework into DataGraph AI to provide deterministic, sound probability bounds on extraction quality.

**Paper Reference:** [BEAVER: An Efficient Deterministic LLM Verifier](https://arxiv.org/pdf/2512.05439)

---

## 🎯 Why BEAVER for DataGraph?

### Current State
- **Empirical Accuracy**: Claims like "90-95% accuracy" based on sampling
- **No Guarantees**: Cannot prove extraction quality for specific inputs
- **Risk Assessment**: Limited ability to identify high-risk extractions
- **Customer Trust**: Hard to justify reliability to enterprise customers

### With BEAVER
- **Deterministic Bounds**: Provable probability ranges like "85.2% ≤ P(correct) ≤ 92.7%"
- **Anytime Guarantees**: Valid bounds at any computational budget
- **Risk Identification**: Automatically flag high-risk extractions
- **Enterprise Ready**: Provide mathematical guarantees for mission-critical data models

---

## 📊 Application Areas

### 1. **Schema Extraction Correctness Verification**

**Problem**: Verify that extracted SQL schema matches ground truth

**Constraint**: Output JSON contains all tables, views, procedures, and relationships from input SQL

**Example**:
```python
# Input: SQL file with 10 tables, 5 views, 3 procedures
# LLM Output: JSON with extracted entities and relationships
# BEAVER Question: "What's the probability this extraction is complete and correct?"
# BEAVER Output: [0.87, 0.94] (87-94% probability of correctness)
```

### 2. **JSON Format Compliance**

**Problem**: Ensure LLM output follows required schema format

**Constraint**: Output must be valid JSON matching DataGraph schema:
```json
{
  "nodes": [{"id": "...", "name": "...", "type": "..."}],
  "edges": [{"source": "...", "target": "...", "relationship_type": "..."}]
}
```

**Example**:
```python
# BEAVER Question: "What's the probability the LLM output is valid JSON?"
# BEAVER Output: [0.92, 0.99] (92-99% probability of valid JSON)
```

### 3. **Relationship Validation**

**Problem**: Verify extracted foreign key relationships are logically consistent

**Constraint**: All foreign key edges reference existing table nodes

**Example**:
```python
# BEAVER Question: "What's the probability all FK references are valid?"
# BEAVER Output: [0.78, 0.88] (78-88% probability - might need review!)
```

### 4. **Privacy Verification**

**Problem**: Ensure customer data doesn't leak into LLM outputs

**Constraint**: Output contains no PII, credentials, or sensitive table names

**Example**:
```python
# BEAVER Question: "What's the probability output contains no PII?"
# BEAVER Output: [0.995, 1.0] (99.5-100% probability - safe!)
```

### 5. **Confidence Scoring**

**Problem**: Replace ad-hoc confidence scores with provable bounds

**Current**: Hardcoded confidence scores (0.85, 0.90)
**With BEAVER**: Mathematically sound probability bounds

---

## 🏗️ Architecture Design

### System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                      DataGraph AI (Existing)                     │
│  ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐    │
│  │   SQL    │   │ Power BI │   │ Databricks│   │ Vision   │    │
│  │Extractor │   │Extractor │   │ Catalog   │   │Extractor │    │
│  └────┬─────┘   └────┬─────┘   └────┬─────┘   └────┬─────┘    │
│       │              │              │              │             │
│       └──────────────┴──────────────┴──────────────┘             │
│                          │                                        │
│                          ▼                                        │
│              ┌───────────────────────┐                           │
│              │   LLM Model Adapter   │                           │
│              │  (Llama, Claude, GPT) │                           │
│              └───────────┬───────────┘                           │
│                          │                                        │
│                          ▼                                        │
│              ┌───────────────────────┐                           │
│              │   Extraction Result   │                           │
│              │  (JSON: nodes/edges)  │                           │
│              └───────────┬───────────┘                           │
└──────────────────────────┼───────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    BEAVER Verification Layer (NEW)               │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                   BEAVER Verifier                         │  │
│  │                                                            │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │  │
│  │  │ Token Trie   │  │   Frontier    │  │ Bound Comp.  │   │  │
│  │  │  Data Struct │  │  Management   │  │   Engine     │   │  │
│  │  └──────────────┘  └──────────────┘  └──────────────┘   │  │
│  │                                                            │  │
│  │  Input: LLM, Prompt, Constraint, Computational Budget     │  │
│  │  Output: [P_LB, P_UB] (Lower/Upper Probability Bounds)    │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Constraint Definitions                       │  │
│  │                                                            │  │
│  │  • Schema Completeness Constraint                         │  │
│  │  • JSON Format Constraint (using grammar)                 │  │
│  │  • Relationship Validity Constraint                       │  │
│  │  • Privacy Leak Constraint                                │  │
│  │  • Custom User-Defined Constraints                        │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │                Risk Assessment Engine                     │  │
│  │                                                            │  │
│  │  • Analyzes probability bounds                            │  │
│  │  • Flags high-risk extractions (P_LB < threshold)         │  │
│  │  • Prioritizes manual review queue                        │  │
│  │  • Generates verification reports                         │  │
│  └──────────────────────────────────────────────────────────┘  │
└───────────────────────────────┬───────────────────────────────────┘
                                │
                                ▼
                    ┌───────────────────────┐
                    │   Enhanced Results    │
                    │  with Verification    │
                    │                       │
                    │  • Original JSON      │
                    │  • Probability Bounds │
                    │  • Risk Level         │
                    │  • Verification Log   │
                    └───────────────────────┘
```

### Integration Points

1. **Post-Extraction Verification** (Recommended Start)
   - Run BEAVER after extraction completes
   - Add verification results to metadata
   - No changes to existing extraction flow

2. **Real-Time Verification** (Advanced)
   - Run BEAVER during extraction
   - Stop early if bounds indicate low quality
   - Saves compute on bad extractions

3. **Batch Verification** (Testing & QA)
   - Run BEAVER on test dataset
   - Compare bounds to ground truth
   - Validate model quality over time

---

## 🔧 Implementation Phases

### Phase 1: Core BEAVER Engine (Weeks 1-3)

**Goal**: Implement core BEAVER algorithm with token trie and frontier management

**Tasks**:
1. ✅ Implement Token Trie data structure
2. ✅ Implement Frontier management (complete/incomplete sequences)
3. ✅ Implement bound computation (P_LB, P_UB)
4. ✅ Implement constraint checking interface
5. ✅ Test with simple constraints (e.g., valid JSON)

**Files to Create**:
```
api/beaver/
├── __init__.py
├── core.py                 # Main BEAVER algorithm
├── token_trie.py           # Token trie data structure
├── frontier.py             # Frontier management
├── bounds.py               # Probability bound computation
└── constraints.py          # Constraint definitions
```

**Key Classes**:

```python
# api/beaver/token_trie.py
class TokenTrieNode:
    def __init__(self):
        self.children: Dict[str, TokenTrieNode] = {}
        self.probability: float = 0.0
        self.is_complete: bool = False
        self.satisfies_constraint: bool = True

class TokenTrie:
    def __init__(self):
        self.root = TokenTrieNode()
    
    def add_sequence(self, tokens: List[str], probability: float):
        """Add a token sequence to the trie"""
        pass
    
    def get_total_probability(self) -> float:
        """Compute total probability of all paths"""
        pass

# api/beaver/frontier.py
class Frontier:
    def __init__(self):
        self.incomplete: List[Tuple[List[str], float]] = []
        self.complete: List[Tuple[List[str], float]] = []
    
    def select_next(self) -> Tuple[List[str], float]:
        """Select next incomplete sequence to expand"""
        pass
    
    def update(self, sequence: List[str], continuations: List[Tuple[str, float]], constraint):
        """Update frontier with new continuations"""
        pass

# api/beaver/core.py
class BEAVERVerifier:
    def __init__(self, model, constraint, budget: int = 1000):
        self.model = model
        self.constraint = constraint
        self.budget = budget  # Max forward passes
        self.trie = TokenTrie()
        self.frontier = Frontier()
    
    def verify(self, prompt: str) -> Tuple[float, float]:
        """
        Returns: (P_LB, P_UB) - Lower and upper bounds on constraint satisfaction
        """
        iterations = 0
        
        # Initialize frontier with empty sequence
        self.frontier.incomplete.append(([], 1.0))
        
        while iterations < self.budget and self.frontier.has_incomplete():
            # Select next sequence to expand
            sequence, prob = self.frontier.select_next()
            
            # Get next-token distribution from LLM
            next_token_dist = self.model.get_next_token_distribution(prompt, sequence)
            
            # Filter tokens that satisfy constraint
            valid_continuations = []
            for token, token_prob in next_token_dist.items():
                new_sequence = sequence + [token]
                if self.constraint.is_prefix_valid(new_sequence):
                    valid_continuations.append((token, token_prob))
            
            # Update trie and frontier
            self.frontier.update(sequence, valid_continuations, self.constraint)
            
            # Update bounds
            P_LB = self.trie.get_complete_probability()
            P_UB = P_LB + self.frontier.get_incomplete_probability()
            
            iterations += 1
            
            # Early stopping if bounds are tight enough
            if P_UB - P_LB < 0.01:  # 1% tolerance
                break
        
        return P_LB, P_UB
```

---

### Phase 2: Constraint Definitions (Week 4)

**Goal**: Define constraints for DataGraph verification tasks

**Constraints to Implement**:

1. **JSON Format Constraint**
```python
# api/beaver/constraints.py
class JSONFormatConstraint:
    """Verify output is valid JSON matching DataGraph schema"""
    
    def __init__(self, schema):
        self.schema = schema
        self.grammar = self._build_grammar()
    
    def is_prefix_valid(self, tokens: List[str]) -> bool:
        """Check if partial JSON is valid so far"""
        partial_json = ''.join(tokens)
        # Use incremental JSON parser
        try:
            json.loads(partial_json)
            return True
        except json.JSONDecodeError as e:
            # Check if it's incomplete (not yet invalid)
            return e.msg.startswith("Unexpected end of JSON")
    
    def is_complete(self, tokens: List[str]) -> bool:
        """Check if JSON is complete and valid"""
        try:
            data = json.loads(''.join(tokens))
            return self._validate_schema(data)
        except:
            return False
```

2. **Schema Completeness Constraint**
```python
class SchemaCompletenessConstraint:
    """Verify extraction includes all expected entities"""
    
    def __init__(self, expected_entities: Set[str]):
        self.expected_entities = expected_entities
    
    def is_prefix_valid(self, tokens: List[str]) -> bool:
        """Always valid (we check at completion)"""
        return True
    
    def is_complete(self, tokens: List[str]) -> bool:
        """Check if all expected entities are in output"""
        try:
            data = json.loads(''.join(tokens))
            extracted_names = {node['name'] for node in data.get('nodes', [])}
            return self.expected_entities.issubset(extracted_names)
        except:
            return False
```

3. **Relationship Validity Constraint**
```python
class RelationshipValidityConstraint:
    """Verify all FK references point to existing tables"""
    
    def is_prefix_valid(self, tokens: List[str]) -> bool:
        """Check partial JSON doesn't have invalid refs"""
        try:
            partial_json = ''.join(tokens)
            data = json.loads(partial_json)
            return self._validate_relationships(data)
        except json.JSONDecodeError:
            return True  # Still building, not invalid yet
    
    def _validate_relationships(self, data: dict) -> bool:
        """Check all edges reference existing nodes"""
        node_ids = {node['id'] for node in data.get('nodes', [])}
        for edge in data.get('edges', []):
            if edge['source'] not in node_ids:
                return False
            if edge['target'] not in node_ids:
                return False
        return True
```

4. **Privacy Constraint**
```python
class PrivacyConstraint:
    """Verify output contains no PII or sensitive data"""
    
    def __init__(self, sensitive_patterns: List[str]):
        self.patterns = [re.compile(p) for p in sensitive_patterns]
    
    def is_prefix_valid(self, tokens: List[str]) -> bool:
        """Check for sensitive data leakage"""
        text = ''.join(tokens)
        for pattern in self.patterns:
            if pattern.search(text):
                return False  # Sensitive data found!
        return True
```

---

### Phase 3: Model Adapter Integration (Week 5)

**Goal**: Integrate BEAVER with DataGraph's model adapters (Llama, Claude)

**Challenge**: BEAVER needs access to next-token probability distributions, but most LLM APIs don't expose this directly.

**Solutions**:

**Option 1: Use Log Probabilities (Best)**
```python
# api/beaver/model_adapters.py
class BEAVERModelAdapter:
    """Adapter to get next-token distributions from LLMs"""
    
    def __init__(self, model_name: str, endpoint: str):
        self.model_name = model_name
        self.endpoint = endpoint
    
    def get_next_token_distribution(self, prompt: str, prefix_tokens: List[str]) -> Dict[str, float]:
        """
        Get probability distribution over next token
        
        Returns: {"token1": 0.3, "token2": 0.2, ...}
        """
        full_prompt = prompt + ''.join(prefix_tokens)
        
        # Call model with logprobs parameter
        response = self._call_model_with_logprobs(full_prompt)
        
        # Convert logprobs to probabilities
        token_probs = {}
        for token, logprob in response['top_logprobs'].items():
            token_probs[token] = math.exp(logprob)
        
        # Normalize to sum to 1
        total = sum(token_probs.values())
        return {k: v/total for k, v in token_probs.items()}
    
    def _call_model_with_logprobs(self, prompt: str, top_k: int = 100):
        """Call LLM API with logprobs enabled"""
        # For OpenAI-compatible APIs (Databricks, Anthropic via gateway)
        response = requests.post(
            self.endpoint,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={
                "prompt": prompt,
                "max_tokens": 1,
                "logprobs": top_k,  # Get top K token probabilities
                "echo": False
            }
        )
        return response.json()
```

**Option 2: Sampling-Based Estimation (Fallback)**
```python
def estimate_token_distribution(self, prompt: str, num_samples: int = 100):
    """
    If logprobs not available, estimate distribution via sampling
    
    Less accurate but works with any LLM API
    """
    token_counts = {}
    for _ in range(num_samples):
        response = self._call_model(prompt, temperature=1.0, max_tokens=1)
        token = response['choices'][0]['text']
        token_counts[token] = token_counts.get(token, 0) + 1
    
    # Convert counts to probabilities
    return {k: v/num_samples for k, v in token_counts.items()}
```

**Option 3: Rejection Sampling Baseline (Paper's Baseline)**
```python
def rejection_sampling_baseline(self, prompt: str, constraint, budget: int = 1000):
    """
    Baseline method from BEAVER paper for comparison
    
    Sample complete sequences and check constraint
    """
    P_LB = 0.0
    P_UB = 1.0
    seen_sequences = set()
    
    tokens_used = 0
    while tokens_used < budget:
        # Sample complete sequence
        sequence, prob = self._sample_sequence(prompt)
        tokens_used += len(sequence)
        
        seq_str = ''.join(sequence)
        if seq_str not in seen_sequences:
            seen_sequences.add(seq_str)
            
            if constraint.is_complete(sequence):
                P_LB += prob
            else:
                P_UB -= prob
    
    return P_LB, P_UB
```

---

### Phase 4: API Integration (Week 6)

**Goal**: Add BEAVER verification endpoints to DataGraph API

**New Endpoints**:

```python
# api/main.py (additions)

@app.post("/api/verify/extraction")
async def verify_extraction(
    session_id: str,
    verification_type: str = "all",  # "format", "completeness", "relationships", "privacy", "all"
    budget: int = 500,  # Computational budget (forward passes)
    user_id: str = Depends(get_current_user_id)
):
    """
    Verify extraction quality using BEAVER
    
    Args:
        session_id: Extraction session to verify
        verification_type: Type of verification to run
        budget: Computational budget (more = tighter bounds)
    
    Returns:
        {
            "session_id": "abc123",
            "verification_results": {
                "format_compliance": {
                    "P_LB": 0.92,
                    "P_UB": 0.99,
                    "risk_level": "low",
                    "confidence": 0.07  # P_UB - P_LB
                },
                "schema_completeness": {
                    "P_LB": 0.87,
                    "P_UB": 0.94,
                    "risk_level": "medium",
                    "confidence": 0.07
                },
                "relationship_validity": {
                    "P_LB": 0.78,
                    "P_UB": 0.88,
                    "risk_level": "high",  # P_LB < 0.85
                    "confidence": 0.10
                },
                "privacy": {
                    "P_LB": 0.995,
                    "P_UB": 1.0,
                    "risk_level": "low",
                    "confidence": 0.005
                }
            },
            "overall_risk": "medium",
            "recommended_action": "manual_review",
            "computation_time": 45.3  # seconds
        }
    """
    from api.beaver.core import BEAVERVerifier
    from api.beaver.constraints import (
        JSONFormatConstraint,
        SchemaCompletenessConstraint,
        RelationshipValidityConstraint,
        PrivacyConstraint
    )
    
    # Load extraction result
    result = await load_extraction_result(session_id, user_id)
    
    # Get original prompt and model
    extraction_metadata = await get_extraction_metadata(session_id, user_id)
    prompt = extraction_metadata['prompt']
    model_name = extraction_metadata['model']
    
    # Initialize BEAVER verifier
    from api.beaver.model_adapters import BEAVERModelAdapter
    model = BEAVERModelAdapter(model_name, get_model_endpoint(model_name))
    
    verification_results = {}
    start_time = time.time()
    
    # Run requested verifications
    if verification_type in ["format", "all"]:
        constraint = JSONFormatConstraint(DATAGRAPH_SCHEMA)
        verifier = BEAVERVerifier(model, constraint, budget)
        P_LB, P_UB = verifier.verify(prompt)
        verification_results["format_compliance"] = {
            "P_LB": P_LB,
            "P_UB": P_UB,
            "risk_level": classify_risk(P_LB),
            "confidence": P_UB - P_LB
        }
    
    if verification_type in ["completeness", "all"]:
        # Extract expected entities from input
        expected_entities = extract_entity_names_from_input(extraction_metadata['input_file'])
        constraint = SchemaCompletenessConstraint(expected_entities)
        verifier = BEAVERVerifier(model, constraint, budget)
        P_LB, P_UB = verifier.verify(prompt)
        verification_results["schema_completeness"] = {
            "P_LB": P_LB,
            "P_UB": P_UB,
            "risk_level": classify_risk(P_LB),
            "confidence": P_UB - P_LB
        }
    
    if verification_type in ["relationships", "all"]:
        constraint = RelationshipValidityConstraint()
        verifier = BEAVERVerifier(model, constraint, budget)
        P_LB, P_UB = verifier.verify(prompt)
        verification_results["relationship_validity"] = {
            "P_LB": P_LB,
            "P_UB": P_UB,
            "risk_level": classify_risk(P_LB),
            "confidence": P_UB - P_LB
        }
    
    if verification_type in ["privacy", "all"]:
        # Define sensitive patterns (SSN, credit cards, emails, etc.)
        sensitive_patterns = [
            r'\b\d{3}-\d{2}-\d{4}\b',  # SSN
            r'\b\d{16}\b',  # Credit card
            r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b',  # Email
        ]
        constraint = PrivacyConstraint(sensitive_patterns)
        verifier = BEAVERVerifier(model, constraint, budget)
        P_LB, P_UB = verifier.verify(prompt)
        verification_results["privacy"] = {
            "P_LB": P_LB,
            "P_UB": P_UB,
            "risk_level": classify_risk(P_LB, threshold=0.99),  # Stricter for privacy
            "confidence": P_UB - P_LB
        }
    
    computation_time = time.time() - start_time
    
    # Determine overall risk and recommended action
    overall_risk = max([v["risk_level"] for v in verification_results.values()],
                      key=lambda x: ["low", "medium", "high"].index(x))
    
    recommended_action = {
        "low": "auto_approve",
        "medium": "manual_review",
        "high": "reject_and_reextract"
    }[overall_risk]
    
    return {
        "session_id": session_id,
        "verification_results": verification_results,
        "overall_risk": overall_risk,
        "recommended_action": recommended_action,
        "computation_time": computation_time
    }


def classify_risk(P_LB: float, threshold: float = 0.85) -> str:
    """Classify risk level based on lower bound"""
    if P_LB >= threshold + 0.05:  # >= 0.90
        return "low"
    elif P_LB >= threshold:  # >= 0.85
        return "medium"
    else:  # < 0.85
        return "high"


@app.get("/api/verify/history")
async def get_verification_history(
    customer_id: Optional[str] = None,
    business_unit_id: Optional[str] = None,
    usecase_id: Optional[str] = None,
    user_id: str = Depends(get_current_user_id)
):
    """Get verification history across extractions"""
    # Query verification results from database
    # Show trends over time, identify patterns
    pass


@app.post("/api/verify/batch")
async def batch_verify_extractions(
    extraction_ids: List[str],
    verification_type: str = "all",
    budget_per_extraction: int = 500,
    user_id: str = Depends(get_current_user_id)
):
    """Run BEAVER verification on multiple extractions"""
    # Useful for QA testing on test dataset
    pass
```

---

### Phase 5: Frontend Integration (Week 7)

**Goal**: Add verification UI to DataGraph frontend

**New Pages/Components**:

1. **Verification Dashboard**
```typescript
// frontend/app/verification/page.tsx
'use client'

import { useState, useEffect } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export default function VerificationPage() {
  const [verificationResults, setVerificationResults] = useState(null)
  const [isVerifying, setIsVerifying] = useState(false)

  const runVerification = async (sessionId: string) => {
    setIsVerifying(true)
    const response = await fetch(`/api/verify/extraction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: sessionId,
        verification_type: 'all',
        budget: 500
      })
    })
    const data = await response.json()
    setVerificationResults(data)
    setIsVerifying(false)
  }

  return (
    <div className="container mx-auto p-8">
      <h1 className="text-3xl font-bold mb-8">BEAVER Verification</h1>
      
      {verificationResults && (
        <div className="space-y-6">
          {/* Overall Risk Card */}
          <Card>
            <CardHeader>
              <CardTitle>Overall Assessment</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <Badge variant={getRiskVariant(verificationResults.overall_risk)}>
                  {verificationResults.overall_risk.toUpperCase()}
                </Badge>
                <span className="text-lg">
                  Recommended Action: <strong>{verificationResults.recommended_action}</strong>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Individual Verification Results */}
          {Object.entries(verificationResults.verification_results).map(([key, result]) => (
            <Card key={key}>
              <CardHeader>
                <CardTitle>{formatVerificationType(key)}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {/* Probability Bounds Visualization */}
                  <div>
                    <div className="flex justify-between mb-2">
                      <span>Lower Bound (P_LB):</span>
                      <span className="font-mono">{(result.P_LB * 100).toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between mb-2">
                      <span>Upper Bound (P_UB):</span>
                      <span className="font-mono">{(result.P_UB * 100).toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between mb-4">
                      <span>Confidence (Width):</span>
                      <span className="font-mono">{(result.confidence * 100).toFixed(1)}%</span>
                    </div>

                    {/* Visual bar showing bounds */}
                    <div className="relative h-8 bg-gray-200 rounded">
                      <div
                        className="absolute h-full bg-green-500 rounded"
                        style={{
                          left: `${result.P_LB * 100}%`,
                          width: `${(result.P_UB - result.P_LB) * 100}%`
                        }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center text-sm font-medium">
                        [{(result.P_LB * 100).toFixed(1)}%, {(result.P_UB * 100).toFixed(1)}%]
                      </div>
                    </div>
                  </div>

                  <Badge variant={getRiskVariant(result.risk_level)}>
                    {result.risk_level.toUpperCase()} RISK
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Computation Time */}
          <Card>
            <CardContent className="pt-6">
              <span className="text-sm text-gray-600">
                Verification completed in {verificationResults.computation_time.toFixed(1)}s
              </span>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

function getRiskVariant(risk: string) {
  switch (risk) {
    case 'low': return 'success'
    case 'medium': return 'warning'
    case 'high': return 'destructive'
    default: return 'default'
  }
}

function formatVerificationType(type: string): string {
  return type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}
```

2. **Verification Button in Extraction Results**
```typescript
// frontend/app/extract/page.tsx (add button)
<Button onClick={() => router.push(`/verification?session=${sessionId}`)}>
  🔍 Verify with BEAVER
</Button>
```

3. **Risk Badge in History View**
```typescript
// frontend/app/history/page.tsx (add column)
{extraction.beaver_verification && (
  <Badge variant={getRiskVariant(extraction.beaver_verification.overall_risk)}>
    {extraction.beaver_verification.overall_risk}
  </Badge>
)}
```

---

### Phase 6: Database Schema Updates (Week 8)

**Goal**: Store verification results in Lakebase

**Schema Additions**:

```sql
-- api/scripts/schema.sql (add to existing)

-- Verification results table
CREATE TABLE IF NOT EXISTS verification_results (
    verification_id SERIAL PRIMARY KEY,
    session_id VARCHAR(255) NOT NULL REFERENCES extractions(session_id),
    verification_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Configuration
    verification_type VARCHAR(50) NOT NULL,  -- 'all', 'format', 'completeness', etc.
    computational_budget INTEGER NOT NULL,
    
    -- Results
    format_compliance_lb FLOAT,
    format_compliance_ub FLOAT,
    schema_completeness_lb FLOAT,
    schema_completeness_ub FLOAT,
    relationship_validity_lb FLOAT,
    relationship_validity_ub FLOAT,
    privacy_lb FLOAT,
    privacy_ub FLOAT,
    
    -- Assessment
    overall_risk VARCHAR(20) NOT NULL,  -- 'low', 'medium', 'high'
    recommended_action VARCHAR(50) NOT NULL,
    
    -- Performance
    computation_time_seconds FLOAT NOT NULL,
    
    -- Metadata
    created_by VARCHAR(255) NOT NULL,
    metadata JSONB
);

CREATE INDEX idx_verification_session ON verification_results(session_id);
CREATE INDEX idx_verification_risk ON verification_results(overall_risk);
CREATE INDEX idx_verification_timestamp ON verification_results(verification_timestamp);

-- Update extractions table to link to latest verification
ALTER TABLE extractions
ADD COLUMN latest_verification_id INTEGER REFERENCES verification_results(verification_id),
ADD COLUMN verification_status VARCHAR(20) DEFAULT 'unverified';  -- 'unverified', 'verified', 'failed'

-- View for quick verification summary
CREATE VIEW extraction_verification_summary AS
SELECT 
    e.session_id,
    e.usecase_id,
    e.source_type,
    e.status AS extraction_status,
    e.verification_status,
    v.overall_risk,
    v.recommended_action,
    v.verification_timestamp,
    v.format_compliance_lb,
    v.format_compliance_ub,
    v.schema_completeness_lb,
    v.schema_completeness_ub
FROM extractions e
LEFT JOIN verification_results v ON e.latest_verification_id = v.verification_id;
```

---

### Phase 7: Performance Optimization (Week 9)

**Goal**: Optimize BEAVER for production performance

**Optimizations**:

1. **Caching**
```python
# Cache token distributions to avoid redundant LLM calls
from functools import lru_cache

class CachedBEAVERModel:
    def __init__(self, base_model):
        self.base_model = base_model
        self.cache = {}
    
    def get_next_token_distribution(self, prompt: str, prefix_tokens: List[str]):
        cache_key = (prompt, tuple(prefix_tokens))
        if cache_key not in self.cache:
            self.cache[cache_key] = self.base_model.get_next_token_distribution(prompt, prefix_tokens)
        return self.cache[cache_key]
```

2. **Parallel Verification**
```python
# Run multiple verifications in parallel
import asyncio

async def parallel_verify(session_id, verification_types):
    tasks = [
        verify_single(session_id, vtype)
        for vtype in verification_types
    ]
    results = await asyncio.gather(*tasks)
    return dict(zip(verification_types, results))
```

3. **Adaptive Budget Allocation**
```python
def adaptive_budget(current_bounds: Tuple[float, float], remaining_budget: int):
    """Allocate more budget to uncertain constraints"""
    P_LB, P_UB = current_bounds
    uncertainty = P_UB - P_LB
    
    if uncertainty < 0.05:  # Already tight
        return 0  # Don't spend more
    elif uncertainty < 0.15:  # Somewhat uncertain
        return remaining_budget // 4
    else:  # Very uncertain
        return remaining_budget // 2
```

4. **Early Stopping**
```python
# Stop verification early if bounds cross failure threshold
def should_stop_early(P_LB: float, P_UB: float, threshold: float = 0.85):
    if P_LB >= threshold + 0.05:
        return True  # Definitely passes
    if P_UB < threshold:
        return True  # Definitely fails
    return False
```

---

### Phase 8: Testing & Validation (Week 10)

**Goal**: Validate BEAVER implementation against ground truth

**Test Suite**:

```python
# tests/test_beaver.py
import pytest
from api.beaver.core import BEAVERVerifier
from api.beaver.constraints import SchemaCompletenessConstraint

def test_beaver_on_known_correct_extraction():
    """Test BEAVER on extraction we know is 100% correct"""
    # Load perfect extraction
    ground_truth = load_ground_truth("test_schema_1")
    
    # Run BEAVER
    verifier = BEAVERVerifier(model, constraint, budget=1000)
    P_LB, P_UB = verifier.verify(ground_truth['prompt'])
    
    # Bounds should be high and tight
    assert P_LB >= 0.90, f"Lower bound too low: {P_LB}"
    assert P_UB - P_LB < 0.10, f"Bounds too wide: {P_UB - P_LB}"


def test_beaver_on_known_incorrect_extraction():
    """Test BEAVER on extraction we know is wrong"""
    # Load bad extraction (missing entities)
    bad_extraction = load_bad_extraction("test_schema_incomplete")
    
    # Run BEAVER
    verifier = BEAVERVerifier(model, constraint, budget=1000)
    P_LB, P_UB = verifier.verify(bad_extraction['prompt'])
    
    # Bounds should be low
    assert P_UB <= 0.50, f"Upper bound too high: {P_UB}"


def test_beaver_vs_rejection_sampling():
    """Compare BEAVER to rejection sampling baseline"""
    # Run both methods
    beaver_bounds = beaver_verify(prompt, constraint, budget=500)
    rejection_bounds = rejection_sampling_verify(prompt, constraint, budget=500)
    
    # BEAVER should have tighter bounds
    beaver_width = beaver_bounds[1] - beaver_bounds[0]
    rejection_width = rejection_bounds[1] - rejection_bounds[0]
    
    assert beaver_width < rejection_width, "BEAVER should be more efficient"


def test_computation_time():
    """Verify BEAVER completes within reasonable time"""
    start = time.time()
    verifier = BEAVERVerifier(model, constraint, budget=500)
    P_LB, P_UB = verifier.verify(prompt)
    duration = time.time() - start
    
    assert duration < 60, f"Verification took too long: {duration}s"
```

**Validation Metrics**:

1. **Bound Quality**: How tight are the bounds?
   - Target: P_UB - P_LB < 0.10 (10% width)

2. **Soundness**: Do bounds contain true probability?
   - Verify on test set with ground truth

3. **Performance**: Computation time vs accuracy trade-off
   - Target: <60s for budget=500

4. **Risk Classification Accuracy**: Do risk levels match reality?
   - Compare to manual review on test set

---

## 📊 Expected Benefits

### Quantitative

1. **Tighter Bounds**: 6-8x tighter than rejection sampling (from paper)
2. **Risk Identification**: 3-4x more high-risk instances detected (from paper)
3. **Compute Efficiency**: Same accuracy with 50-70% less compute
4. **Quality Assurance**: Reduce manual review by 40-60%

### Qualitative

1. **Customer Trust**: Provide mathematical guarantees
2. **Compliance**: Meet enterprise audit requirements
3. **Risk Management**: Proactive identification of issues
4. **Scientific Rigor**: Replace ad-hoc confidence scores

---

## 💰 Cost Analysis

### Development Costs

| Phase | Duration | Effort | Dependencies |
|-------|----------|--------|--------------|
| Core Engine | 3 weeks | 1 engineer | None |
| Constraints | 1 week | 1 engineer | Phase 1 |
| Model Adapter | 1 week | 1 engineer | Phase 1 |
| API Integration | 1 week | 1 backend engineer | Phases 1-3 |
| Frontend | 1 week | 1 frontend engineer | Phase 4 |
| Database | 1 week | 1 backend engineer | Phase 4 |
| Optimization | 1 week | 1 engineer | Phases 1-6 |
| Testing | 1 week | 1 engineer | All phases |

**Total:** 10 weeks, 1-2 engineers

### Runtime Costs

**Compute Costs**:
- BEAVER verification: ~500-1000 LLM forward passes per extraction
- Cost per verification: $0.10-0.50 (depending on model)
- If verifying 10% of extractions: Adds 10-50% to inference costs

**Storage Costs**:
- Verification results: ~1KB per verification
- Negligible storage impact

**Trade-off**:
- Verification adds cost but reduces risk
- Consider selective verification (only high-value extractions)

---

## 🎯 Success Metrics

### Phase 1-3 (Core Implementation)
- [ ] BEAVER verifier passes unit tests
- [ ] Bounds converge with increasing budget
- [ ] Soundness proven on synthetic dataset

### Phase 4-6 (Integration)
- [ ] Verification API endpoint functional
- [ ] Frontend displays verification results
- [ ] Results stored in Lakebase

### Phase 7-8 (Production)
- [ ] Verification completes in <60s
- [ ] Bounds within 10% width
- [ ] Risk classification >90% accurate

### Business Impact
- [ ] Reduce manual review time by 40%
- [ ] Zero false negatives on high-risk extractions
- [ ] Customer adoption >50% for mission-critical extractions

---

## 🚀 Quick Start Implementation

### Minimal Viable BEAVER (1 week prototype)

If you want to start small, implement this minimal version first:

```python
# api/beaver/simple_beaver.py
"""
Simplified BEAVER implementation for proof-of-concept
Uses rejection sampling as baseline (simpler than full BEAVER)
"""

def simple_verify(model, prompt, constraint, num_samples=100):
    """
    Simple verification using sampling
    
    Returns probability bounds based on observed samples
    """
    satisfying_samples = 0
    total_probability = 0.0
    
    for _ in range(num_samples):
        # Sample one complete sequence
        sequence = model.generate(prompt, max_tokens=500)
        
        # Check if it satisfies constraint
        if constraint.is_complete(sequence):
            satisfying_samples += 1
            # Approximate probability (uniform assumption)
            total_probability += 1.0 / num_samples
    
    # Wilson score interval for binomial proportion
    from scipy import stats
    p_hat = satisfying_samples / num_samples
    conf_interval = stats.binom.interval(0.95, num_samples, p_hat)
    P_LB = conf_interval[0] / num_samples
    P_UB = conf_interval[1] / num_samples
    
    return P_LB, P_UB
```

This gives you:
- ✅ Probability bounds (not as tight as full BEAVER)
- ✅ Works with any LLM API (no logprobs needed)
- ✅ Implementation in 1 day
- ✅ Proof of concept for stakeholders

Then iterate to full BEAVER for tighter bounds!

---

## 📚 References

1. **BEAVER Paper**: https://arxiv.org/pdf/2512.05439
2. **DataGraph AI Documentation**: `README.md`
3. **Prefix-Closed Constraints**: See paper Section 3.2
4. **Token Trie Data Structure**: See paper Section 4.1
5. **Soundness Proofs**: See paper Section 4.3

---

## 🤝 Next Steps

1. **Review this plan** with engineering team
2. **Prototype simple_verify** (1 day) to demonstrate concept
3. **Get stakeholder buy-in** on full implementation
4. **Start Phase 1** (core BEAVER engine)
5. **Iterate and refine** based on results

---

**Questions? Need clarification on any section?**

Contact: [Your Team]

