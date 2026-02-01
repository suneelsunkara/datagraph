# Migration Timeline - Visual Guide

## 🎯 What You'll See

### The Main View

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Migration Timeline                    📊 150 objects across 4 phases   │
├─────────────────────────────────────────────────────────────────────────┤
│  Group by: [Phase][Type][Risk]  Risk: [🟢][🟡][🟠][🔴]  Zoom: [-] 100% [+] │
├──────────────┬──────────────────────────────────────────────────────────┤
│   Object     │   Phase 1   │   Phase 2   │   Phase 3   │   Phase 4    │
│              │  Days 1-14  │  Days 15-28 │  Days 29-42 │  Days 43-56  │
├──────────────┼──────────────────────────────────────────────────────────┤
│ 🎯 Phase 1   │ ▓▓▓▓▓▓▓▓▓▓▓ 12 objects ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓       │
│  ▼ Expanded  │                                                          │
│   🟢 table_a │ ███ 2d  87%                                              │
│   🟢 view_b  │ ███ 2d  92%                                              │
│   🟡 func_c  │ ████ 3d  78% ────────→ (dependency)                      │
│              │                                                          │
│ 🏗️ Phase 2   │              ▓▓▓▓▓▓▓▓▓ 15 objects ▓▓▓▓▓▓▓▓▓▓▓▓▓▓        │
│  ▲ Collapsed │                                                          │
│              │                                                          │
│ ⚙️ Phase 3   │                            ▓▓▓▓▓▓▓ 20 objects ▓▓▓▓▓▓▓   │
│  ▲ Collapsed │                                                          │
└──────────────┴──────────────────────────────────────────────────────────┘
```

## 📊 Visual Elements Explained

### 1. Timeline Bars

Each bar represents one database object:

```
🟢 Low Risk (Green Bar)
┌─────────────┐
│ 2d    │ 95% │  ← Duration: 2 days | Confidence: 95%
└─────────────┘

🟡 Medium Risk (Yellow Bar)
┌──────────────────┐
│ 3d      │  82%   │  ← Duration: 3 days | Confidence: 82%
└──────────────────┘

🟠 High Risk (Orange Bar)
┌───────────────────────┐
│ 4d        │   68%     │  ← Duration: 4 days | Confidence: 68%
└───────────────────────┘

🔴 Critical Risk (Red Bar)
┌──────────────────────────────┐
│ 5d          │      45%       │  ← Duration: 5 days | Confidence: 45%
└──────────────────────────────┘
```

### 2. Dependency Lines

Arrows show which objects depend on others:

```
Object A ─────────────→ Object B
  (must be           (can only be
   done first)         done after A)

Example:
table_customer ───→ view_customer_summary
               └──→ proc_update_customer
```

### 3. Phase Swimlanes

Background colors indicate phase boundaries:

```
│         Phase 1         │         Phase 2         │
│       (Blue tint)       │      (Purple tint)      │
│ Days 1-14               │ Days 15-28              │
│                         │                         │
│ ███ object_1            │                         │
│   ███ object_2          │                         │
│     ████ object_3───────┼───→ ████ object_4       │
│                         │       ████ object_5     │
```

## 🎛️ Interactive Controls

### Group By Selector

```
┌─────────────────────────────────┐
│  Group by: [Phase][Type][Risk]  │
└─────────────────────────────────┘
        ↓         ↓         ↓
     Active    Inactive  Inactive
```

**Phase View** (Default):
```
🎯 Phase 1: Foundation (15 objects)
🏗️ Phase 2: Core Infrastructure (18 objects)
⚙️ Phase 3: Business Logic (22 objects)
🚨 Phase 4: Critical & Complex (8 objects)
```

**Type View**:
```
📊 TABLE (25 objects)
👁️ VIEW (18 objects)
⚡ FUNCTION (12 objects)
🔧 PROCEDURE (8 objects)
```

**Risk View**:
```
🟢 LOW (30 objects)
🟡 MEDIUM (20 objects)
🟠 HIGH (10 objects)
🔴 CRITICAL (3 objects)
```

### Risk Filters

```
Risk: [🟢] [🟡] [🟠] [🔴]
       ↑     ↑     ↑     ↑
     Active Active Inactive Inactive
     
→ Shows only LOW and MEDIUM risk objects
```

### Zoom Controls

```
[-] 100% [+]
 ↑   ↑    ↑
Zoom Out | Zoom In
        Current

At 50%:  ███  (Compact, see more)
At 100%: ████████  (Standard)
At 200%: ████████████████  (Detailed)
```

## 🎨 Color Coding System

### Risk Levels
| Color | Risk | Meaning | Action |
|-------|------|---------|--------|
| 🟢 | Low | High confidence, few dependencies | Safe to migrate early |
| 🟡 | Medium | Moderate complexity | Plan carefully |
| 🟠 | High | Low confidence or many deps | Requires extra testing |
| 🔴 | Critical | Very risky, complex | Manual validation required |

### Phase Colors
| Phase | Color | Purpose |
|-------|-------|---------|
| Phase 1 | 🔵 Blue | Foundation objects |
| Phase 2 | 🟣 Purple | Core infrastructure |
| Phase 3 | 🩷 Pink | Business logic |
| Phase 4 | 🔴 Red | Critical & complex |

## 📱 Hover Interactions

When you hover over a timeline bar:

```
┌──────────────────────────────┐
│ DATABASE.SCHEMA.CUSTOMER_VIEW│  ← Full object name
│ Type: view                   │
│ Duration: 3 days             │
│ Confidence: 87%              │
│ Dependencies: 2              │  ← Objects this depends on
│ Used by: 5                   │  ← Objects that depend on this
└──────────────────────────────┘
```

## 🔄 Usage Workflows

### Workflow 1: Quick Risk Assessment

```
Step 1: Open Migration Timeline
   ↓
Step 2: Click "Risk" in Group By
   ↓
Step 3: Expand 🔴 CRITICAL group
   ↓
Step 4: Review red bars
   ↓
Result: Identify highest-risk objects
```

### Workflow 2: Phase Planning

```
Step 1: Keep "Phase" grouping
   ↓
Step 2: Expand 🎯 Phase 1
   ↓
Step 3: Count objects & check timeline
   ↓
Step 4: Note dependencies (arrows)
   ↓
Result: Know exactly what to migrate first
```

### Workflow 3: Dependency Analysis

```
Step 1: Find object of interest
   ↓
Step 2: Look for outgoing arrows ─→
   ↓
Step 3: Follow arrows to dependencies
   ↓
Step 4: Check their phase positions
   ↓
Result: Understand migration prerequisites
```

## 📐 Reading the Timeline

### Example 1: Simple Object

```
Object Name: sales_table
├─ Position: Phase 1, Day 1
├─ Bar Length: 2 days
├─ Bar Color: Green (low risk)
├─ Confidence: 95%
└─ Dependencies: None

Interpretation: 
✓ Safe to migrate immediately
✓ Only takes 2 days
✓ Nothing blocks it
✓ High confidence extraction
```

### Example 2: Complex Object

```
Object Name: complex_view
├─ Position: Phase 3, Day 30
├─ Bar Length: 4 days
├─ Bar Color: Orange (high risk)
├─ Confidence: 68%
├─ Dependencies: 3 objects
└─ Used by: 7 objects

Interpretation:
⚠️ Wait until Phase 3 (Day 30)
⚠️ Needs 4 days to migrate
⚠️ High risk - test thoroughly
⚠️ Must migrate 3 dependencies first
⚠️ 7 objects can't be done until this is complete
```

### Example 3: Critical Path

```
Phase 1          Phase 2          Phase 3
  ↓                ↓                ↓
table_a ────→ view_b ─────→ proc_c
(Day 1)      (Day 15)      (Day 30)
2 days       3 days        4 days

Total Critical Path: 9 days
Cannot be parallelized - must be sequential
```

## 🎯 Quick Reference

### Object Row Format
```
[Icon] object_name │ ████ duration confidence │
  ↑         ↑              ↑       ↑
Risk    Short name    Timeline   Metrics
```

### Reading Dependencies
```
A ───→ B    "A depends on B" (B must be done first)
A ←─── B    "B depends on A" (A must be done first)

Multiple:
A ───→ B
  └──→ C    "A depends on both B and C"
```

### Timeline Position
```
Left side = Earlier in migration
Right side = Later in migration

Phase boundaries every 14 days:
Day 1-14:   Phase 1 (Blue background)
Day 15-28:  Phase 2 (Purple background)
Day 29-42:  Phase 3 (Pink background)
Day 43-56:  Phase 4 (Red background)
```

## 💡 Pro Tips

1. **Start with Risk View**: Quickly identify problems
2. **Use Zoom**: Zoom out for overview, zoom in for details
3. **Follow Arrows**: Understand migration order
4. **Check Hover Info**: Get full context without clutter
5. **Filter Strategically**: Focus on one risk level at a time
6. **Group by Type**: Plan migrations by object category
7. **Phase View for Timeline**: Best for schedule planning

## 🚀 Getting Started

1. Navigate to **Migration Timeline** from sidebar (Calendar icon 📅)
2. Or click the purple **Migration Timeline** button on Review Graph page
3. Select your grouping preference (Phase recommended to start)
4. Expand groups to see objects
5. Hover over bars for details
6. Follow dependency arrows
7. Use zoom and filters to focus

## 📤 Export

Click **Export** button to:
- Save timeline as PNG image
- Include in presentations
- Share with stakeholders
- Document migration plan

---

**Key Takeaway**: This is a **visual-first** tool. You should be able to understand the migration plan **at a glance** through colors, positions, and arrows - not by reading lots of text.

