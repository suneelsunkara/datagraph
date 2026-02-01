"use client";

import React, { useCallback, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  Handle,
  Position,
  NodeProps,
  ConnectionMode,
  MarkerType,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Key, Database, GitBranch } from 'lucide-react';

interface ERDColumn {
  name: string;
  data_type: string;
  is_nullable?: boolean;
  is_primary_key?: boolean;
}

interface TableNodeData {
  label: string;
  tableName: string;
  columns: ERDColumn[];
  tableType: string;
}

// Custom Table Node Component
function TableNode({ data }: { data: TableNodeData }) {
  const { tableName, columns, tableType } = data;

  return (
    <div className="bg-white border-2 border-blue-500 rounded-lg shadow-lg min-w-[280px] max-w-[350px]">
      {/* Table Header */}
      <div className="bg-blue-500 text-white px-3 py-2 rounded-t-lg flex items-center gap-2">
        <Database className="h-4 w-4" />
        <span className="font-semibold text-sm truncate">{tableName}</span>
        {tableType && (
          <span className="ml-auto text-xs bg-blue-600 px-2 py-0.5 rounded">
            {tableType}
          </span>
        )}
      </div>

      {/* Columns List */}
      <div className="bg-white max-h-[400px] overflow-y-auto">
        {columns && columns.length > 0 ? (
          <div className="divide-y divide-gray-200">
            {columns.map((col, idx) => (
              <div
                key={idx}
                className={`px-3 py-1.5 flex items-start gap-2 text-xs hover:bg-blue-50 ${
                  col.is_primary_key ? 'bg-yellow-50' : ''
                }`}
              >
                {col.is_primary_key && (
                  <Key className="h-3 w-3 text-yellow-600 flex-shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className={`font-medium truncate ${col.is_primary_key ? 'text-yellow-800' : 'text-gray-900'}`}>
                    {col.name}
                  </div>
                  <div className="text-gray-500 text-[10px] truncate">
                    {col.data_type}
                    {col.is_nullable === false && (
                      <span className="ml-1 text-red-600">NOT NULL</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-3 py-2 text-xs text-gray-500 italic">
            No columns
          </div>
        )}
      </div>

      {/* Connection Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-blue-500 !w-2 !h-2"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!bg-blue-500 !w-2 !h-2"
      />
      <Handle
        type="target"
        position={Position.Top}
        className="!bg-blue-500 !w-2 !h-2"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!bg-blue-500 !w-2 !h-2"
      />
    </div>
  );
}

// Custom View Node Component
function ViewNode({ data }: { data: TableNodeData }) {
  const { tableName, columns } = data;

  return (
    <div className="bg-white border-2 border-green-500 rounded-lg shadow-lg min-w-[280px] max-w-[350px]">
      {/* View Header */}
      <div className="bg-green-500 text-white px-3 py-2 rounded-t-lg flex items-center gap-2">
        <Database className="h-4 w-4" />
        <span className="font-semibold text-sm truncate">{tableName}</span>
        <span className="ml-auto text-xs bg-green-600 px-2 py-0.5 rounded">VIEW</span>
      </div>

      {/* Columns List */}
      <div className="bg-white max-h-[400px] overflow-y-auto">
        {columns && columns.length > 0 ? (
          <div className="divide-y divide-gray-200">
            {columns.slice(0, 10).map((col, idx) => (
              <div key={idx} className="px-3 py-1.5 text-xs hover:bg-green-50">
                <div className="font-medium text-gray-900 truncate">{col.name}</div>
                <div className="text-gray-500 text-[10px] truncate">{col.data_type}</div>
              </div>
            ))}
            {columns.length > 10 && (
              <div className="px-3 py-1.5 text-xs text-gray-500 italic text-center">
                +{columns.length - 10} more columns
              </div>
            )}
          </div>
        ) : (
          <div className="px-3 py-2 text-xs text-gray-500 italic">No columns</div>
        )}
      </div>

      {/* Connection Handles */}
      <Handle type="target" position={Position.Left} className="!bg-green-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Right} className="!bg-green-500 !w-2 !h-2" />
      <Handle type="target" position={Position.Top} className="!bg-green-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-green-500 !w-2 !h-2" />
    </div>
  );
}

// Custom Function Node Component
function FunctionNode({ data }: { data: TableNodeData }) {
  const { tableName, columns } = data;

  return (
    <div className="bg-white border-2 border-purple-500 rounded-lg shadow-lg min-w-[280px] max-w-[350px]">
      {/* Function Header */}
      <div className="bg-purple-500 text-white px-3 py-2 rounded-t-lg flex items-center gap-2">
        <GitBranch className="h-4 w-4" />
        <span className="font-semibold text-sm truncate">{tableName}</span>
        <span className="ml-auto text-xs bg-purple-600 px-2 py-0.5 rounded">FUNCTION</span>
      </div>

      {/* Parameters/Returns */}
      <div className="bg-white max-h-[200px] overflow-y-auto">
        {columns && columns.length > 0 ? (
          <div className="divide-y divide-gray-200">
            {columns.slice(0, 5).map((col, idx) => (
              <div key={idx} className="px-3 py-1.5 text-xs hover:bg-purple-50">
                <div className="font-medium text-gray-900 truncate">{col.name}</div>
                <div className="text-gray-500 text-[10px] truncate">{col.data_type}</div>
              </div>
            ))}
            {columns.length > 5 && (
              <div className="px-3 py-1.5 text-xs text-gray-500 italic text-center">
                +{columns.length - 5} more parameters
              </div>
            )}
          </div>
        ) : (
          <div className="px-3 py-2 text-xs text-gray-500 italic">No parameters</div>
        )}
      </div>

      {/* Connection Handles */}
      <Handle type="target" position={Position.Left} className="!bg-purple-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Right} className="!bg-purple-500 !w-2 !h-2" />
      <Handle type="target" position={Position.Top} className="!bg-purple-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-purple-500 !w-2 !h-2" />
    </div>
  );
}

// Custom Procedure Node Component  
function ProcedureNode({ data }: { data: TableNodeData }) {
  const { tableName, columns } = data;
  // Columns array contains parameters for procedures (mode, type, name)
  const parameters = columns || [];

  return (
    <div className="bg-white border-2 border-orange-500 rounded-lg shadow-lg min-w-[280px] max-w-[350px]">
      <div className="bg-orange-500 text-white px-3 py-2 rounded-t-lg flex items-center gap-2">
        <GitBranch className="h-4 w-4" />
        <span className="font-semibold text-sm truncate">{tableName}</span>
        <span className="ml-auto text-xs bg-orange-600 px-2 py-0.5 rounded">PROCEDURE</span>
      </div>
      {parameters.length > 0 && (
        <div className="px-3 py-2 max-h-48 overflow-y-auto">
          {parameters.slice(0, 10).map((param: any, idx: number) => (
            <div key={idx} className="flex items-center gap-2 py-1 text-xs border-b border-gray-100 last:border-0">
              <span className="text-orange-600 font-medium text-[10px] px-1.5 py-0.5 bg-orange-50 rounded">
                {param.mode || 'IN'}
              </span>
              <span className="font-medium text-gray-800 flex-1 truncate">
                {param.name}
              </span>
              <span className="text-gray-500 text-[10px]">{param.data_type}</span>
            </div>
          ))}
          {parameters.length > 10 && (
            <div className="text-center text-[10px] text-gray-400 py-1">
              +{parameters.length - 10} more parameters
            </div>
          )}
        </div>
      )}
      {parameters.length === 0 && (
        <div className="px-3 py-2 text-xs text-gray-600">Stored Procedure (no parameters)</div>
      )}
      <Handle type="target" position={Position.Left} className="!bg-orange-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Right} className="!bg-orange-500 !w-2 !h-2" />
      <Handle type="target" position={Position.Top} className="!bg-orange-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-orange-500 !w-2 !h-2" />
    </div>
  );
}

// Custom Model Node Component
function ModelNode({ data }: { data: TableNodeData }) {
  const { tableName } = data;

  return (
    <div className="bg-white border-2 border-pink-500 rounded-lg shadow-lg min-w-[280px] max-w-[350px]">
      <div className="bg-pink-500 text-white px-3 py-2 rounded-t-lg flex items-center gap-2">
        <Database className="h-4 w-4" />
        <span className="font-semibold text-sm truncate">{tableName}</span>
        <span className="ml-auto text-xs bg-pink-600 px-2 py-0.5 rounded">MODEL</span>
      </div>
      <div className="px-3 py-2 text-xs text-gray-600">ML Model</div>
      <Handle type="target" position={Position.Left} className="!bg-pink-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Right} className="!bg-pink-500 !w-2 !h-2" />
      <Handle type="target" position={Position.Top} className="!bg-pink-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-pink-500 !w-2 !h-2" />
    </div>
  );
}

// Custom Volume Node Component
function VolumeNode({ data }: { data: TableNodeData }) {
  const { tableName } = data;

  return (
    <div className="bg-white border-2 border-cyan-500 rounded-lg shadow-lg min-w-[280px] max-w-[350px]">
      <div className="bg-cyan-500 text-white px-3 py-2 rounded-t-lg flex items-center gap-2">
        <Database className="h-4 w-4" />
        <span className="font-semibold text-sm truncate">{tableName}</span>
        <span className="ml-auto text-xs bg-cyan-600 px-2 py-0.5 rounded">VOLUME</span>
      </div>
      <div className="px-3 py-2 text-xs text-gray-600">File Storage</div>
      <Handle type="target" position={Position.Left} className="!bg-cyan-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Right} className="!bg-cyan-500 !w-2 !h-2" />
      <Handle type="target" position={Position.Top} className="!bg-cyan-500 !w-2 !h-2" />
      <Handle type="source" position={Position.Bottom} className="!bg-cyan-500 !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = {
  table: TableNode,
  view: ViewNode,
  function: FunctionNode,
  procedure: ProcedureNode,
  model: ModelNode,
  volume: VolumeNode,
};

interface ERDDiagramProps {
  nodes: any[];
  edges: any[];
}

export function ERDDiagram({ nodes: rawNodes, edges: rawEdges }: ERDDiagramProps) {
  // Convert ERD nodes to ReactFlow nodes with intelligent hierarchical layout
  const nodes: Node[] = useMemo(() => {
    if (!rawNodes || rawNodes.length === 0) return [];

    // Build dependency graph
    const incomingEdges: Record<string, string[]> = {};
    const outgoingEdges: Record<string, string[]> = {};
    
    rawEdges.forEach(edge => {
      if (!incomingEdges[edge.to]) incomingEdges[edge.to] = [];
      if (!outgoingEdges[edge.from]) outgoingEdges[edge.from] = [];
      incomingEdges[edge.to].push(edge.from);
      outgoingEdges[edge.from].push(edge.to);
    });

    // Calculate depth for each node (hierarchical level)
    const depths: Record<string, number> = {};
    const visited = new Set<string>();
    
    function calculateDepth(nodeId: string, depth: number = 0): number {
      if (visited.has(nodeId)) return depths[nodeId] || depth;
      visited.add(nodeId);
      
      const parents = incomingEdges[nodeId] || [];
      if (parents.length === 0) {
        depths[nodeId] = 0; // Root node
        return 0;
      }
      
      const maxParentDepth = Math.max(...parents.map(p => calculateDepth(p, depth)));
      depths[nodeId] = maxParentDepth + 1;
      return depths[nodeId];
    }
    
    // Calculate depths for all nodes
    rawNodes.forEach(node => calculateDepth(node.id));
    
    // Group nodes by depth
    const levels: Record<number, any[]> = {};
    rawNodes.forEach(node => {
      const depth = depths[node.id] || 0;
      if (!levels[depth]) levels[depth] = [];
      levels[depth].push(node);
    });
    
    // Layout parameters
    const levelSpacing = 500; // Vertical space between levels
    const nodeSpacing = 380;  // Horizontal space between nodes
    const startX = 50;
    const startY = 50;
    
    // Position nodes by level
    return rawNodes.map(node => {
      const depth = depths[node.id] || 0;
      const levelNodes = levels[depth];
      const indexInLevel = levelNodes.indexOf(node);
      const levelWidth = levelNodes.length * nodeSpacing;
      const offsetX = startX + (levelWidth / 2) - (levelNodes.length * nodeSpacing / 2);
      
      // Map node type to component type
      let nodeType = 'table';
      if (node.type === 'view') nodeType = 'view';
      else if (node.type === 'function') nodeType = 'function';
      else if (node.type === 'procedure') nodeType = 'procedure';
      else if (node.type === 'model') nodeType = 'model';
      
      return {
        id: node.id,
        type: nodeType,
        position: {
          x: offsetX + (indexInLevel * nodeSpacing),
          y: startY + (depth * levelSpacing),
        },
        data: {
          label: node.name,
          tableName: node.name,
          columns: node.parameters || node.columns || [],  // Use parameters for procedures, columns for tables/views
          tableType: node.metadata?.table_type || node.type?.toUpperCase(),
        },
      };
    });
  }, [rawNodes, rawEdges]);

  // Convert ERD edges to ReactFlow edges with enhanced styling
  const edges: Edge[] = useMemo(() => {
    if (!rawEdges || rawEdges.length === 0) return [];

    return rawEdges.map((edge, index) => {
      // Determine edge style based on type
      const isForeignKey = edge.type === 'foreign_key';
      const isViewDep = edge.type === 'view_dependency';
      const isFunctionDep = edge.type === 'function_call' || edge.type === 'table_read';
      const isLineage = edge.type === 'lineage';
      const isReferences = edge.type === 'references';
      
      let color = '#10b981'; // default green
      let label = edge.type;
      
      if (isForeignKey) {
        color = '#3b82f6'; // blue for FK
        // Show FK columns if available
        if (edge.fk_columns && edge.fk_columns.length > 0) {
          label = `FK (${edge.fk_columns.join(', ')})`;
        } else {
          label = 'FK';
        }
      } else if (isLineage) {
        color = '#8b5cf6'; // purple for lineage
        label = edge.label || 'lineage';
      } else if (isReferences) {
        color = '#14b8a6'; // teal for references
        label = 'references';
      } else if (isViewDep) {
        color = '#10b981'; // green for views
        label = 'uses';
      } else if (isFunctionDep) {
        color = '#a855f7'; // purple for functions
        label = 'reads';
      }
      
      return {
        id: `edge-${index}`,
        source: edge.from,
        target: edge.to,
        type: 'smoothstep',
        animated: isForeignKey || isLineage,
        style: {
          stroke: color,
          strokeWidth: isForeignKey ? 3 : 2,
          strokeDasharray: isReferences ? '5,5' : undefined, // Dashed for references
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: color,
          width: isForeignKey ? 30 : 25,
          height: isForeignKey ? 30 : 25,
        },
        label: label,
        labelStyle: {
          fill: color,
          fontSize: isForeignKey ? 12 : 11,
          fontWeight: isForeignKey ? 700 : 600,
        },
        labelBgStyle: {
          fill: '#ffffff',
          fillOpacity: 0.95,
          stroke: color,
          strokeWidth: 1,
        },
        labelBgPadding: [8, 4] as [number, number],
      };
    });
  }, [rawEdges]);

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-[600px] bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
        <div className="text-center">
          <Database className="h-12 w-12 text-gray-400 mx-auto mb-2" />
          <p className="text-gray-600 font-medium">No tables to display</p>
          <p className="text-gray-500 text-sm mt-1">
            The selected schema appears to be empty
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-[800px] bg-gray-50 rounded-lg border border-gray-300">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        connectionMode={ConnectionMode.Loose}
        fitView
        fitViewOptions={{
          padding: 0.2,
          minZoom: 0.1,
          maxZoom: 1.5,
        }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{
          type: 'smoothstep',
          animated: false,
        }}
      >
        <Background color="#e5e7eb" gap={16} />
        <Controls />
        <MiniMap
          nodeColor={(node) => {
            if (node.type === 'view') return '#10b981';
            return '#3b82f6';
          }}
          maskColor="rgba(0, 0, 0, 0.1)"
        />
      </ReactFlow>
    </div>
  );
}

