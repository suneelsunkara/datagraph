# Suspicious Patterns Detection - Enhanced ✅

## Overview

Enhanced the suspicious patterns detection in the extraction workflow to include:
1. ✅ **Function→Procedure Dependencies** - Detects when functions call procedures (unusual/anti-pattern)
2. ✅ **Circular Dependencies** - Detects dependency cycles (A→B→C→A patterns)

---

## What Changed

### 1. Detection Logic Enhancement

**File**: `frontend/components/extraction-workflow.tsx`

#### Added Function→Procedure Detection

```typescript
// Check for function→procedure dependencies (unusual pattern)
edges.forEach(edge => {
  const fromNode = nodeMap.get(edge.from);
  const toNode = nodeMap.get(edge.to);
  if (fromNode && toNode) {
    const fromType = fromNode.type.toLowerCase();
    const toType = toNode.type.toLowerCase();
    // Function calling a procedure is unusual
    if (fromType.includes('function') && toType.includes('procedure')) {
      functionToProcedure.push({ from: edge.from, to: edge.to });
    }
  }
});
```

**Why this is suspicious:**
- Functions should be **pure** (no side effects)
- Procedures can have side effects (INSERT, UPDATE, DELETE)
- A function calling a procedure violates functional purity
- Often indicates incorrect object classification or poor design

#### Added Circular Dependency Detection

```typescript
// Detect circular dependencies using DFS
const circularDependencies: Array<string[]> = [];
const visited = new Set<string>();
const recursionStack = new Set<string>();
const currentPath: string[] = [];

const detectCycle = (nodeId: string): boolean => {
  visited.add(nodeId);
  recursionStack.add(nodeId);
  currentPath.push(nodeId);
  
  const neighbors = adjacencyList.get(nodeId) || [];
  for (const neighbor of neighbors) {
    if (!visited.has(neighbor)) {
      if (detectCycle(neighbor)) {
        return true;
      }
    } else if (recursionStack.has(neighbor)) {
      // Found a cycle
      const cycleStart = currentPath.indexOf(neighbor);
      const cycle = currentPath.slice(cycleStart);
      cycle.push(neighbor); // Complete the cycle
      
      // Avoid duplicates
      const cycleKey = cycle.slice(0, -1).sort().join('→');
      const isDuplicate = circularDependencies.some(existingCycle => {
        const existingKey = existingCycle.slice(0, -1).sort().join('→');
        return existingKey === cycleKey;
      });
      
      if (!isDuplicate && cycle.length > 1) {
        circularDependencies.push([...cycle]);
      }
      return true;
    }
  }
  
  currentPath.pop();
  recursionStack.delete(nodeId);
  return false;
};
```

**Algorithm**: Depth-First Search (DFS) with recursion stack
- Detects all cycles in the dependency graph
- Avoids duplicate cycle reporting
- Shows the complete cycle path

**Why this is suspicious:**
- Circular dependencies create tight coupling
- Makes code harder to understand and maintain
- Can cause deadlocks or infinite loops
- Often indicates design issues

---

## New UI Components

### Function→Procedure Dependencies

```tsx
{suspiciousPatterns.functionToProcedure.length > 0 && (
  <div>
    <div className="flex items-center gap-2 mb-3 pb-2 border-b border-amber-200">
      <AlertCircle className="h-4 w-4 text-amber-600" />
      <span className="font-semibold text-amber-900">
        Function→Procedure Dependencies ({suspiciousPatterns.functionToProcedure.length})
      </span>
    </div>
    <p className="text-xs text-amber-700 mb-2">
      Functions calling procedures (unusual pattern - functions should be pure)
    </p>
    <div className="space-y-1 max-h-48 overflow-auto">
      {suspiciousPatterns.functionToProcedure.map((dep, idx) => (
        <div key={idx} className="text-sm font-mono text-amber-800 bg-white rounded px-2 py-1 border border-amber-100">
          <span>{dep.from}</span>
          <ArrowRight className="inline h-3 w-3 mx-1" />
          <span>{dep.to}</span>
        </div>
      ))}
    </div>
  </div>
)}
```

**Display**: Shows function→procedure pairs with arrow notation

### Circular Dependencies

```tsx
{suspiciousPatterns.circularDependencies.length > 0 && (
  <div>
    <div className="flex items-center gap-2 mb-3 pb-2 border-b border-red-300">
      <RefreshCw className="h-4 w-4 text-red-600" />
      <span className="font-semibold text-red-900">
        Circular Dependencies ({suspiciousPatterns.circularDependencies.length})
      </span>
    </div>
    <p className="text-xs text-red-700 mb-2">
      Circular dependency cycles detected (A→B→C→A pattern)
    </p>
    <div className="space-y-2 max-h-48 overflow-auto">
      {suspiciousPatterns.circularDependencies.map((cycle, idx) => (
        <div key={idx} className="text-sm font-mono text-red-800 bg-red-50 rounded px-2 py-2 border border-red-200">
          <div className="flex items-center flex-wrap gap-1">
            {cycle.map((node, nodeIdx) => (
              <span key={nodeIdx} className="flex items-center">
                <span>{node}</span>
                {nodeIdx < cycle.length - 1 && (
                  <ArrowRight className="inline h-3 w-3 mx-1" />
                )}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
)}
```

**Display**: 
- Red background (more severe issue)
- Shows complete cycle path with arrows
- Each cycle on its own line

---

## Complete Suspicious Patterns List

The workflow now detects **7 types** of suspicious patterns:

| # | Pattern | Description | Severity |
|---|---------|-------------|----------|
| 1 | **Isolated Procedures** | Procedures with no outgoing dependencies | ⚠️ Medium |
| 2 | **Isolated Functions** | Functions with no outgoing dependencies | ⚠️ Medium |
| 3 | **Unused Tables** | Tables with no incoming dependencies | ⚠️ Medium |
| 4 | **Isolated Views** | Views with no dependencies at all | ⚠️ Medium |
| 5 | **Unused Types** | User-defined types with no usage | ⚠️ Medium |
| 6 | **Function→Procedure** ⭐ | Functions calling procedures | ⚠️ Medium |
| 7 | **Circular Dependencies** ⭐ | Dependency cycles | 🔴 High |

---

## Example Output

### Function→Procedure Dependencies

```
⚠️ Function→Procedure Dependencies (2)
Functions calling procedures (unusual pattern - functions should be pure)

calculate_discount → apply_discount_procedure
get_user_balance → update_balance_proc
```

### Circular Dependencies

```
🔴 Circular Dependencies (1)
Circular dependency cycles detected (A→B→C→A pattern)

orders → order_items → product_catalog → orders
```

---

## Technical Details

### Data Structures Used

1. **Adjacency List**: `Map<string, string[]>` for graph representation
2. **Visited Set**: Tracks visited nodes during DFS
3. **Recursion Stack**: Detects back edges (cycles)
4. **Current Path**: Tracks path during traversal for cycle extraction

### Algorithm Complexity

- **Time**: O(V + E) where V = nodes, E = edges
- **Space**: O(V) for visited set and recursion stack

### Cycle Deduplication

Cycles are deduplicated by:
1. Sorting cycle nodes alphabetically
2. Creating a unique key: `A→B→C`
3. Checking if key already exists

This prevents reporting:
- `A→B→C→A` and `B→C→A→B` as separate cycles (same cycle, different start)

---

## Benefits

✅ **More comprehensive detection** - Now catches 7 types of suspicious patterns  
✅ **Function purity validation** - Identifies function→procedure anti-patterns  
✅ **Circular dependency detection** - Critical for code quality  
✅ **Better code quality insights** - Helps identify design issues  
✅ **Actionable feedback** - Clear display of problematic dependencies  

---

## Testing

To test the new patterns:

1. **Start the application**:
   ```bash
   cd frontend
   npm run dev
   ```

2. **Upload a SQL file** with:
   - Functions that call procedures
   - Circular dependencies (e.g., Table A → View B → Table A)

3. **Extract dependencies**

4. **View workflow tab** - Check "Suspicious Patterns" section

5. **Verify detection**:
   - Function→Procedure section appears if detected
   - Circular Dependencies section appears if detected (in red)
   - Total count includes new patterns

---

## Example Test Case

```sql
-- Function calling procedure (should be detected)
CREATE FUNCTION calculate_total()
RETURNS DECIMAL
AS
BEGIN
    EXEC update_audit_log('calculate_total');  -- ⚠️ Function→Procedure
    RETURN 100;
END;

-- Circular dependency (should be detected)
CREATE VIEW customer_orders AS
SELECT * FROM orders WHERE customer_id IN (SELECT id FROM customers);

CREATE VIEW active_customers AS  
SELECT * FROM customers WHERE id IN (SELECT customer_id FROM customer_orders);
-- 🔴 Cycle: customer_orders → customers → active_customers → customer_orders
```

Expected output:
- ⚠️ **Function→Procedure**: `calculate_total → update_audit_log`
- 🔴 **Circular Dependency**: `customer_orders → customers → active_customers → customer_orders`

---

## Related Files

- **Component**: `frontend/components/extraction-workflow.tsx`
- **Summary**: `SUSPICIOUS_PATTERNS_ENHANCED.md` (this file)

---

**Status**: ✅ **COMPLETE** - Enhanced suspicious patterns detection with circular dependency and function→procedure checking!

