#!/usr/bin/env python3
"""
Training Data Validation Script - ENHANCED
Validates data quality before training CodeLlama with LoRA adapters
Run this BEFORE starting training to catch issues early!

ENHANCED FEATURES:
- Validates all node types (Phase 1, 2, 3)
- Validates all edge types (Phase 1, 2, 3)
- Database-specific type checking
- Comprehensive coverage analysis
"""

import json
import sys
from pathlib import Path
from typing import Dict, List, Tuple, Any
from collections import defaultdict, Counter
import re

# Import centralized type definitions
# Add scripts directory to path so we can import dependency_types_config
script_dir = Path(__file__).parent
if str(script_dir) not in sys.path:
    sys.path.insert(0, str(script_dir))

try:
    from dependency_types_config import (
        VALID_NODE_TYPES,
        VALID_EDGE_TYPES,
        NODE_TYPE_DESCRIPTIONS,
        EDGE_TYPE_DESCRIPTIONS,
        NODE_TYPES_REQUIRING_PARENT,
        NODE_TYPES_REQUIRING_TIMING,
        get_supported_types_for_database,
        get_coverage_stats,
        validate_node,
        validate_edge
    )
    CONFIG_AVAILABLE = True
except ImportError:
    print("⚠️  Warning: dependency_types_config.py not found")
    print("   Using basic type validation only")
    CONFIG_AVAILABLE = False
    # Fallback to basic types
    VALID_NODE_TYPES = {"table", "view", "function", "procedure"}
    VALID_EDGE_TYPES = {"view_dependency", "function_dependency", "procedure_dependency"}

class TrainingDataValidator:
    """Validate training data for CodeLlama LoRA fine-tuning."""
    
    def __init__(self, data_path: str, max_seq_length: int = 4096):
        self.data_path = Path(data_path)
        self.max_seq_length = max_seq_length
        self.issues = defaultdict(list)
        self.stats = defaultdict(int)
        
        # Track discovered types for coverage analysis
        self.discovered_node_types = set()
        self.discovered_edge_types = set()
        
    def validate_all(self, splits: List[str] = ['train', 'val', 'test']) -> Dict[str, Any]:
        """Run all validation checks."""
        print("="*80)
        print("🔍 TRAINING DATA VALIDATION")
        print("="*80)
        print()
        
        results = {
            'total_schemas': 0,
            'valid_schemas': 0,
            'issues_found': {},
            'statistics': {},
            'recommendations': []
        }
        
        for split in splits:
            print(f"\n📂 Validating {split} split...")
            split_path = self.data_path / split
            
            if not split_path.exists():
                print(f"   ❌ Directory not found: {split_path}")
                continue
            
            schema_dirs = [d for d in split_path.iterdir() if d.is_dir()]
            print(f"   Found {len(schema_dirs)} schemas")
            
            for i, schema_dir in enumerate(schema_dirs):
                if (i + 1) % 100 == 0:
                    print(f"   Progress: {i+1}/{len(schema_dirs)}")
                
                self.validate_schema(schema_dir, split)
                results['total_schemas'] += 1
        
        # Calculate statistics
        results['valid_schemas'] = results['total_schemas'] - len(self.issues['critical'])
        results['issues_found'] = dict(self.issues)
        results['statistics'] = dict(self.stats)
        results['recommendations'] = self.generate_recommendations()
        
        return results
    
    def validate_schema(self, schema_dir: Path, split: str):
        """Validate a single schema directory."""
        schema_name = schema_dir.name
        
        # 1. Check ground truth file exists
        gt_file = schema_dir / "schema_dependencies.json"
        if not gt_file.exists():
            self.issues['critical'].append(f"{split}/{schema_name}: Missing ground truth file")
            return
        
        # 2. Validate JSON format
        try:
            with open(gt_file, 'r', encoding='utf-8') as f:
                ground_truth = json.load(f)
        except json.JSONDecodeError as e:
            self.issues['critical'].append(f"{split}/{schema_name}: Invalid JSON - {e}")
            return
        except UnicodeDecodeError:
            self.issues['critical'].append(f"{split}/{schema_name}: Invalid encoding (not UTF-8)")
            return
        
        # 3. Validate ground truth structure
        if not self.validate_ground_truth_structure(ground_truth, schema_name, split):
            return
        
        # 4. Check SQL files exist
        sql_files = ground_truth.get('files', [])
        for sql_file in sql_files:
            sql_path = schema_dir / sql_file
            if not sql_path.exists():
                self.issues['critical'].append(f"{split}/{schema_name}: Missing SQL file {sql_file}")
        
        # 5. Validate SQL content and token length
        total_sql = ""
        for sql_file in sql_files:
            sql_path = schema_dir / sql_file
            if sql_path.exists():
                try:
                    with open(sql_path, 'r', encoding='utf-8') as f:
                        sql_content = f.read()
                        total_sql += f"-- File: {sql_file}\n{sql_content}\n\n"
                        
                        # Check for suspicious patterns
                        if len(sql_content) == 0:
                            self.issues['warning'].append(f"{split}/{schema_name}/{sql_file}: Empty file")
                        
                        if len(sql_content) > 50000:  # Very long file
                            self.issues['warning'].append(f"{split}/{schema_name}/{sql_file}: Very long ({len(sql_content)} chars)")
                
                except UnicodeDecodeError:
                    self.issues['critical'].append(f"{split}/{schema_name}/{sql_file}: Invalid encoding")
        
        # 6. Estimate token count (rough estimate: 1 token ≈ 4 chars)
        estimated_tokens = len(total_sql) / 4
        
        # Add database identifier (from training script)
        database = ground_truth.get('database', 'UNKNOWN')
        prompt_overhead = 500  # Instruction + formatting
        estimated_tokens += prompt_overhead + len(database) / 4
        
        if estimated_tokens > self.max_seq_length * 1.1:  # 10% buffer
            self.issues['critical'].append(
                f"{split}/{schema_name}: Token count too high (~{int(estimated_tokens)} vs {self.max_seq_length} max)"
            )
        elif estimated_tokens > self.max_seq_length * 0.9:  # 90% threshold
            self.issues['warning'].append(
                f"{split}/{schema_name}: Near token limit (~{int(estimated_tokens)} / {self.max_seq_length})"
            )
        
        # 7. Validate nodes reference actual SQL objects
        self.validate_nodes_match_sql(ground_truth, total_sql, schema_name, split)
        
        # 8. Validate edges reference existing nodes
        self.validate_edges_reference_nodes(ground_truth, schema_name, split)
        
        # 9. Track statistics
        self.stats['total_nodes'] += len(ground_truth.get('nodes', []))
        self.stats['total_edges'] += len(ground_truth.get('edges', []))
        self.stats[f'database_{database.lower()}'] += 1
        self.stats[f'domain_{ground_truth.get("domain", "unknown")}'] += 1
    
    def validate_ground_truth_structure(self, gt: Dict, schema_name: str, split: str) -> bool:
        """Validate ground truth JSON has required fields and valid types."""
        required_fields = ['schema_name', 'database', 'domain', 'files', 'nodes', 'edges']
        
        for field in required_fields:
            if field not in gt:
                self.issues['critical'].append(f"{split}/{schema_name}: Missing field '{field}'")
                return False
        
        database = gt.get('database', 'UNKNOWN').upper()
        
        # Validate nodes structure
        if not isinstance(gt['nodes'], list):
            self.issues['critical'].append(f"{split}/{schema_name}: 'nodes' must be a list")
            return False
        
        if len(gt['nodes']) == 0:
            self.issues['warning'].append(f"{split}/{schema_name}: Empty nodes list")
        
        node_ids = set()
        
        for i, node in enumerate(gt['nodes']):
            if not isinstance(node, dict):
                self.issues['critical'].append(f"{split}/{schema_name}: Node {i} is not a dict")
                continue
            
            # Use centralized validation if available
            if CONFIG_AVAILABLE:
                is_valid, errors = validate_node(node, database)
                for error in errors:
                    self.issues['critical'].append(f"{split}/{schema_name}: Node {i}: {error}")
                
                # Track node type
                node_type = node.get('type')
                if node_type:
                    self.discovered_node_types.add(node_type)
                    self.stats[f'node_type_{node_type}'] += 1
            else:
                # Fallback validation
                required_node_fields = ['id', 'type', 'source_file']
                for field in required_node_fields:
                    if field not in node:
                        self.issues['critical'].append(f"{split}/{schema_name}: Node {i} missing '{field}'")
                
                # Check type validity
                node_type = node.get('type')
                if node_type and node_type not in VALID_NODE_TYPES:
                    self.issues['warning'].append(
                        f"{split}/{schema_name}: Node {i} has unknown type '{node_type}'"
                    )
            
            # Collect node IDs for edge validation
            if 'id' in node:
                node_ids.add(node['id'])
        
        # Validate edges structure
        if not isinstance(gt['edges'], list):
            self.issues['critical'].append(f"{split}/{schema_name}: 'edges' must be a list")
            return False
        
        for i, edge in enumerate(gt['edges']):
            if not isinstance(edge, dict):
                self.issues['critical'].append(f"{split}/{schema_name}: Edge {i} is not a dict")
                continue
            
            # Use centralized validation if available
            if CONFIG_AVAILABLE:
                is_valid, errors = validate_edge(edge, node_ids, database)
                for error in errors:
                    self.issues['critical'].append(f"{split}/{schema_name}: Edge {i}: {error}")
                
                # Track edge type
                edge_type = edge.get('type')
                if edge_type:
                    self.discovered_edge_types.add(edge_type)
                    self.stats[f'edge_type_{edge_type}'] += 1
            else:
                # Fallback validation
                required_edge_fields = ['from', 'to', 'type']
                for field in required_edge_fields:
                    if field not in edge:
                        self.issues['critical'].append(f"{split}/{schema_name}: Edge {i} missing '{field}'")
                
                # Check type validity
                edge_type = edge.get('type')
                if edge_type and edge_type not in VALID_EDGE_TYPES:
                    self.issues['warning'].append(
                        f"{split}/{schema_name}: Edge {i} has unknown type '{edge_type}'"
                    )
                
                # Check node references
                from_id = edge.get('from')
                to_id = edge.get('to')
                if from_id and from_id not in node_ids:
                    self.issues['critical'].append(
                        f"{split}/{schema_name}: Edge {i} references non-existent 'from' node: {from_id}"
                    )
                if to_id and to_id not in node_ids:
                    self.issues['critical'].append(
                        f"{split}/{schema_name}: Edge {i} references non-existent 'to' node: {to_id}"
                    )
        
        return True
    
    def validate_nodes_match_sql(self, gt: Dict, sql: str, schema_name: str, split: str):
        """Check if nodes reference objects that exist in SQL."""
        sql_lower = sql.lower()
        
        for node in gt.get('nodes', []):
            node_id = node.get('id', '')
            node_type = node.get('type', '')
            
            # Extract object name from node_id (format: schema.object_name)
            if '.' in node_id:
                object_name = node_id.split('.')[-1].lower()
            else:
                object_name = node_id.lower()
            
            # Check if object_name appears in SQL
            # This is a simple check - may have false positives/negatives
            if object_name not in sql_lower:
                self.issues['info'].append(
                    f"{split}/{schema_name}: Node '{node_id}' not found in SQL (may be false positive)"
                )
    
    def validate_edges_reference_nodes(self, gt: Dict, schema_name: str, split: str):
        """Check if edges reference existing nodes."""
        node_ids = {node['id'] for node in gt.get('nodes', [])}
        
        for i, edge in enumerate(gt.get('edges', [])):
            from_id = edge.get('from')
            to_id = edge.get('to')
            
            if from_id not in node_ids:
                self.issues['critical'].append(
                    f"{split}/{schema_name}: Edge {i} references non-existent 'from' node: {from_id}"
                )
            
            if to_id not in node_ids:
                self.issues['critical'].append(
                    f"{split}/{schema_name}: Edge {i} references non-existent 'to' node: {to_id}"
                )
    
    def generate_recommendations(self) -> List[str]:
        """Generate recommendations based on found issues."""
        recommendations = []
        
        # Critical issues
        critical_count = len(self.issues.get('critical', []))
        if critical_count > 0:
            recommendations.append(
                f"❌ CRITICAL: Found {critical_count} critical issues that WILL cause training to fail. "
                "Fix these before training!"
            )
        
        # Token length issues
        token_issues = [i for i in self.issues.get('critical', []) if 'Token count' in i]
        if len(token_issues) > 10:
            recommendations.append(
                f"⚠️  Many schemas exceed token limit. Consider:\n"
                f"   - Increase max_seq_length in training_config.yaml (current: {self.max_seq_length})\n"
                f"   - Or regenerate schemas with less SQL content\n"
                f"   - Or filter out long schemas before training"
            )
        
        # Empty nodes/edges
        empty_warnings = [i for i in self.issues.get('warning', []) if 'Empty' in i]
        if len(empty_warnings) > 5:
            recommendations.append(
                f"⚠️  Many schemas have empty nodes/edges. This reduces training quality.\n"
                f"   Regenerate data with more complexity."
            )
        
        # Database distribution
        db_counts = {k: v for k, v in self.stats.items() if k.startswith('database_')}
        if db_counts:
            min_count = min(db_counts.values())
            max_count = max(db_counts.values())
            if max_count > min_count * 1.5:  # More than 50% imbalance
                recommendations.append(
                    f"⚠️  Database distribution is imbalanced: {db_counts}\n"
                    f"   Model may perform better on over-represented databases.\n"
                    f"   Regenerate with balanced distribution."
                )
        
        # Good case
        if critical_count == 0 and len(self.issues.get('warning', [])) < 10:
            recommendations.append("✅ Data quality looks good! Safe to proceed with training.")
        
        return recommendations
    
    def print_report(self, results: Dict[str, Any]):
        """Print validation report."""
        print("\n" + "="*80)
        print("📊 VALIDATION REPORT")
        print("="*80)
        print()
        
        # Summary
        print("📈 Summary:")
        print(f"   Total schemas: {results['total_schemas']}")
        print(f"   Valid schemas: {results['valid_schemas']}")
        print(f"   Failed validation: {results['total_schemas'] - results['valid_schemas']}")
        print()
        
        # Issues breakdown
        print("🐛 Issues Found:")
        for severity, issues in results['issues_found'].items():
            if issues:
                print(f"\n   {severity.upper()} ({len(issues)} issues):")
                # Show first 10 of each type
                for issue in issues[:10]:
                    print(f"      • {issue}")
                if len(issues) > 10:
                    print(f"      ... and {len(issues) - 10} more")
        
        if not any(results['issues_found'].values()):
            print("   ✅ No issues found!")
        
        print()
        
        # Statistics
        print("📊 Statistics:")
        stats = results['statistics']
        print(f"   Total nodes: {stats.get('total_nodes', 0):,}")
        print(f"   Total edges: {stats.get('total_edges', 0):,}")
        
        if results['total_schemas'] > 0:
            avg_nodes = stats.get('total_nodes', 0) / results['total_schemas']
            avg_edges = stats.get('total_edges', 0) / results['total_schemas']
            print(f"   Avg nodes/schema: {avg_nodes:.1f}")
            print(f"   Avg edges/schema: {avg_edges:.1f}")
        
        # Database distribution
        db_stats = {k.replace('database_', ''): v for k, v in stats.items() if k.startswith('database_')}
        if db_stats:
            print(f"\n   Database distribution:")
            for db, count in sorted(db_stats.items()):
                pct = count / results['total_schemas'] * 100
                print(f"      {db.upper()}: {count} ({pct:.1f}%)")
        
        # TYPE COVERAGE ANALYSIS (Enhanced)
        if CONFIG_AVAILABLE and (self.discovered_node_types or self.discovered_edge_types):
            print("\n" + "="*80)
            print("🎯 DEPENDENCY TYPE COVERAGE ANALYSIS")
            print("="*80)
            
            # Calculate coverage
            coverage = get_coverage_stats(self.discovered_node_types, self.discovered_edge_types, target_phase=3)
            
            print(f"\n📊 Coverage Metrics:")
            print(f"   Node Type Coverage: {coverage['node_coverage']:.1f}%")
            print(f"   Edge Type Coverage: {coverage['edge_coverage']:.1f}%")
            print(f"   Overall Coverage: {coverage['overall_coverage']:.1f}%")
            print(f"   Target Phase: {coverage['phase']}")
            
            # Node types found
            print(f"\n📌 Node Types Found ({len(self.discovered_node_types)}):")
            for ntype in sorted(self.discovered_node_types):
                count = stats.get(f'node_type_{ntype}', 0)
                status = "✅" if ntype in VALID_NODE_TYPES else "⚠️ "
                desc = NODE_TYPE_DESCRIPTIONS.get(ntype, "Unknown type") if CONFIG_AVAILABLE else ""
                print(f"      {status} {ntype}: {count:,} instances - {desc}")
            
            # Edge types found
            print(f"\n🔗 Edge Types Found ({len(self.discovered_edge_types)}):")
            for etype in sorted(self.discovered_edge_types):
                count = stats.get(f'edge_type_{etype}', 0)
                status = "✅" if etype in VALID_EDGE_TYPES else "⚠️ "
                desc = EDGE_TYPE_DESCRIPTIONS.get(etype, "Unknown type") if CONFIG_AVAILABLE else ""
                print(f"      {status} {etype}: {count:,} instances - {desc}")
            
            # Missing high-priority types
            if coverage['missing_node_types'] or coverage['missing_edge_types']:
                print(f"\n❌ Missing Types (Phase {coverage['phase']}):")
                
                if coverage['missing_node_types']:
                    print(f"\n   Missing Node Types:")
                    for ntype in sorted(coverage['missing_node_types']):
                        desc = NODE_TYPE_DESCRIPTIONS.get(ntype, "")
                        print(f"      • {ntype} - {desc}")
                
                if coverage['missing_edge_types']:
                    print(f"\n   Missing Edge Types:")
                    for etype in sorted(coverage['missing_edge_types']):
                        desc = EDGE_TYPE_DESCRIPTIONS.get(etype, "")
                        print(f"      • {etype} - {desc}")
                
                print(f"\n   💡 To improve coverage:")
                print(f"      1. Run: python 00_load_training_data.py")
                print(f"      2. Enhanced generator includes all missing types")
                print(f"      3. Expected coverage: 70-95% (Phase 2-3)")
            else:
                print(f"\n✅ EXCELLENT! All Phase {coverage['phase']} types present!")
            
            print("\n" + "="*80)
        
        print()
        
        # Recommendations
        print("💡 Recommendations:")
        for rec in results['recommendations']:
            print(f"   {rec}")
        
        print()
        print("="*80)
        
        # Exit code
        critical_count = len(results['issues_found'].get('critical', []))
        if critical_count > 0:
            print(f"\n❌ VALIDATION FAILED: {critical_count} critical issues found")
            print("   Fix these issues before starting training!")
            return 1
        else:
            print("\n✅ VALIDATION PASSED: Data is ready for training")
            return 0


def main():
    """Main validation function."""
    import argparse
    
    parser = argparse.ArgumentParser(description='Validate training data for CodeLlama LoRA fine-tuning')
    parser.add_argument(
        '--data-path',
        type=str,
        default='../phase1_training_data/data/sql_sources',
        help='Path to training data directory (contains train/val/test)'
    )
    parser.add_argument(
        '--max-seq-length',
        type=int,
        default=4096,
        help='Maximum sequence length for tokenization (from training_config.yaml)'
    )
    parser.add_argument(
        '--splits',
        nargs='+',
        default=['train', 'val', 'test'],
        help='Which splits to validate (default: train val test)'
    )
    parser.add_argument(
        '--export-report',
        type=str,
        help='Export report to JSON file'
    )
    
    args = parser.parse_args()
    
    # Resolve data path
    data_path = Path(args.data_path)
    if not data_path.exists():
        # Try relative to script location
        script_dir = Path(__file__).parent
        data_path = script_dir / args.data_path
    
    if not data_path.exists():
        print(f"❌ Error: Data path not found: {args.data_path}")
        print(f"   Tried: {data_path}")
        return 1
    
    print(f"📂 Data path: {data_path}")
    print(f"📏 Max sequence length: {args.max_seq_length}")
    print(f"📦 Validating splits: {', '.join(args.splits)}")
    print()
    
    # Run validation
    validator = TrainingDataValidator(data_path, args.max_seq_length)
    results = validator.validate_all(args.splits)
    exit_code = validator.print_report(results)
    
    # Export report if requested
    if args.export_report:
        with open(args.export_report, 'w') as f:
            json.dump(results, f, indent=2)
        print(f"\n📄 Report exported to: {args.export_report}")
    
    return exit_code


if __name__ == "__main__":
    sys.exit(main())

