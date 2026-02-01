# Frontend Documentation

## Overview

Modern web interface built with **Next.js 14** (App Router), **React**, **TypeScript**, and **shadcn/ui**. Provides comprehensive UI for SQL dependency extraction, testing, and analysis.

---

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript
- **UI Library:** React 18
- **Styling:** Tailwind CSS
- **Components:** shadcn/ui (Radix UI primitives)
- **Charts:** Recharts
- **Icons:** Lucide React
- **State Management:** React hooks (useState, useEffect)

---

## Project Structure

```
frontend/
├── app/                          # Next.js App Router pages
│   ├── extract/                  # Production extraction workflow
│   ├── run-tests/                # Batch testing interface
│   ├── test-results/             # Test results visualization
│   ├── model-comparison/         # Model performance comparison
│   ├── visualize-dependencies/   # Dependency graph viewer
│   ├── feedback/                 # User feedback form
│   ├── product-backlog/          # Feature request board
│   ├── layout.tsx                # Root layout with sidebar
│   └── page.tsx                  # Landing page
│
├── components/                   # Reusable React components
│   ├── ui/                       # shadcn/ui components
│   ├── app-sidebar.tsx           # Main navigation sidebar
│   ├── page-header.tsx           # Page header component
│   └── user-badge.tsx            # User authentication badge
│
├── lib/                          # Utility functions
│   ├── auth.ts                   # Authentication helpers
│   └── utils.ts                  # General utilities
│
├── hooks/                        # Custom React hooks
│   └── use-mobile.ts             # Mobile detection hook
│
├── public/                       # Static assets
│   └── *.svg                     # Icons and images
│
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript config
├── tailwind.config.ts            # Tailwind config
└── next.config.ts                # Next.js config
```

---

## Key Pages

### `/extract` - Production Extraction

**Purpose:** Main workflow for uploading SQL files and extracting dependencies.

**Features:**
- Multi-file upload with drag-and-drop
- Database type selection (Oracle, PostgreSQL, MySQL, SQL Server)
- Model selection with context limit warnings
- Real-time streaming progress
- Dependency graph visualization
- Results export

**Key Components:**
```typescript
// File upload
<input type="file" multiple accept=".sql" />

// Model selector
<select>
  <option>Llama 3.1 8B Instruct</option>
  <option>Claude Sonnet 4</option>
</select>

// Results display
{nodes.map(node => <NodeCard node={node} />)}
{edges.map(edge => <EdgeCard edge={edge} />)}
```

---

### `/run-tests` - Batch Testing

**Purpose:** Run automated tests on multiple schemas to evaluate model performance.

**Features:**
- Model selection (multi-select)
- Sample size configuration
- Data split selection (train, val, test)
- Real-time progress bar with streaming updates
- Per-schema results display
- Export to CSV

**API Integration:**
```typescript
const response = await fetch('http://localhost:8000/api/run-tests', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    models: selectedModels,
    num_samples: 100,
    data_split: 'test'
  })
});

// Handle streaming response
const reader = response.body?.getReader();
const decoder = new TextDecoder();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  const text = decoder.decode(value);
  // Parse SSE data
}
```

---

### `/test-results` - Results Visualization

**Purpose:** View and analyze test results with comprehensive charts.

**Features:**
- **Overview Tab:**
  - Performance metrics (Overall F1, Node F1, Edge F1)
  - Performance by database (MySQL, Oracle, PostgreSQL, SQL Server)
  - Complexity vs Accuracy chart
  - Readiness assessment

- **By Database Tab:**
  - Detailed breakdown by database type
  - SQL dialect comparison

- **By Domain Tab:**
  - Performance by business domain (Healthcare, Finance, etc.)

- **Object Types Tab:**
  - Accuracy by object type (tables, views, procedures, etc.)
  - Detection performance analysis

- **Dependencies Tab:**
  - Accuracy by dependency type
  - Relationship detection analysis

- **Errors Tab:**
  - Failed tests with error details
  - Debugging information

**Charts Used:**
- Bar charts (Recharts `<BarChart>`)
- Horizontal bar charts for comparisons
- Scatter plots for complexity analysis
- Progress bars for metrics

---

### `/model-comparison` - Model Performance

**Purpose:** Compare performance across different models.

**Features:**
- **Overview:**
  - Overall accuracy comparison
  - Object detection comparison
  - Dependency detection comparison

- **By Database:**
  - Which model is best for each database?
  - Side-by-side comparison

- **By Domain:**
  - Domain-specific model performance
  - Best model per domain

- **Object Types:**
  - Object detection accuracy by model and database
  - Model strengths analysis

- **Dependencies:**
  - Dependency detection by model
  - Relationship extraction comparison

**Key Visualizations:**
```typescript
<BarChart data={modelMetrics}>
  <XAxis dataKey="model" />
  <YAxis domain={[0, 100]} />
  <Bar dataKey="accuracy" fill="#3b82f6" />
</BarChart>
```

---

### `/visualize-dependencies` - Graph Viewer

**Purpose:** Interactive visualization of extracted dependencies.

**Features:**
- Node list with filtering by type
- Edge list with relationship types
- Summary statistics
- Export functionality

**Data Structure:**
```typescript
interface DependencyNode {
  id: string;
  type: "table" | "view" | "function" | "procedure" | "trigger";
  source_file: string;
}

interface DependencyEdge {
  from: string;
  to: string;
  type: string;  // view_dependency, foreign_key, etc.
  confidence?: number;
}
```

---

### `/feedback` - User Feedback

**Purpose:** Collect user feedback on the application.

**Features:**
- Feedback form (name, email, region, feedback text)
- Sentiment selection (positive/negative)
- Recent feedback display
- Feedback statistics

**Storage:** localStorage
```typescript
localStorage.setItem('userFeedbacks', JSON.stringify(feedbacks));
```

---

### `/product-backlog` - Feature Requests

**Purpose:** Public feature request and voting board.

**Features:**
- Submit feature requests
- Vote on existing features
- Filter by status (open, in-progress, completed)
- Sort by votes

**Storage:** localStorage
```typescript
localStorage.setItem('productBacklog', JSON.stringify(features));
```

---

## Components

### UI Components (`components/ui/`)

Reusable shadcn/ui components:

- **button.tsx** - Button variants
- **card.tsx** - Card container
- **input.tsx** - Form input
- **textarea.tsx** - Multi-line text input
- **select.tsx** - Dropdown select
- **badge.tsx** - Status badges
- **tabs.tsx** - Tab navigation
- **table.tsx** - Data tables
- **dialog.tsx** - Modal dialogs
- **progress.tsx** - Progress bars
- **toast.tsx** - Notifications

### Custom Components

#### `app-sidebar.tsx`
Main navigation sidebar with routes.

**Usage:**
```typescript
<AppSidebar>
  <SidebarItem href="/extract" icon={Upload}>Extract</SidebarItem>
  <SidebarItem href="/run-tests" icon={Play}>Run Tests</SidebarItem>
</AppSidebar>
```

#### `page-header.tsx`
Page title and description header.

**Usage:**
```typescript
<PageHeader
  title="Test Results"
  description="View and analyze test results"
/>
```

---

## State Management

### Local State (React Hooks)

Most pages use local state with `useState` and `useEffect`:

```typescript
const [data, setData] = useState<TestResult[]>([]);
const [loading, setLoading] = useState(true);

useEffect(() => {
  fetchData();
}, []);
```

### Data Persistence

**localStorage** for client-side persistence:
- User feedback
- Feature requests
- User preferences

**Session storage** for temporary data:
- Upload sessions
- Form state

---

## API Integration

### Base URL Configuration

Set in environment variables:
```bash
# .env.local
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### Fetch Pattern

```typescript
const fetchData = async () => {
  try {
    const response = await fetch('http://localhost:8000/api/endpoint');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    setData(data);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    setLoading(false);
  }
};
```

### Streaming Responses

For Server-Sent Events:
```typescript
const reader = response.body?.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const chunk = decoder.decode(value);
  const lines = chunk.split('\n');
  
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const data = JSON.parse(line.slice(6));
      handleData(data);
    }
  }
}
```

---

## Styling

### Tailwind CSS

Utility-first CSS framework:

```tsx
<div className="flex items-center gap-4 p-6 rounded-lg bg-white shadow-md">
  <h1 className="text-2xl font-bold text-gray-900">Title</h1>
</div>
```

### Color Scheme

- **Primary:** Blue (`bg-blue-600`)
- **Success:** Green (`bg-green-600`)
- **Warning:** Yellow (`bg-yellow-600`)
- **Error:** Red (`bg-red-600`)
- **Muted:** Gray (`text-muted-foreground`)

### Responsive Design

Mobile-first responsive design:
```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  {/* Responsive grid */}
</div>
```

---

## Development

### Running Locally

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open in browser
open http://localhost:3000
```

### Building for Production

```bash
# Create optimized production build
npm run build

# Start production server
npm run start
```

### Linting & Formatting

```bash
# Run ESLint
npm run lint

# Fix linting errors
npm run lint --fix
```

---

## Adding New Pages

### 1. Create Page File

```bash
mkdir -p app/your-feature
touch app/your-feature/page.tsx
```

### 2. Create Page Component

```typescript
"use client";

export default function YourFeaturePage() {
  return (
    <div className="p-8">
      <h1>Your Feature</h1>
    </div>
  );
}
```

### 3. Add to Sidebar

Edit `components/app-sidebar.tsx`:
```typescript
<SidebarMenuItem>
  <SidebarMenuButton asChild>
    <Link href="/your-feature">
      <Icon />
      <span>Your Feature</span>
    </Link>
  </SidebarMenuButton>
</SidebarMenuItem>
```

---

## Common Patterns

### Loading State

```typescript
if (loading) {
  return (
    <div className="flex items-center justify-center h-screen">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent" />
    </div>
  );
}
```

### Error Handling

```typescript
if (error) {
  return (
    <div className="p-8 text-center">
      <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
      <p className="text-red-600">{error}</p>
    </div>
  );
}
```

### Empty State

```typescript
if (data.length === 0) {
  return (
    <Card className="p-12 text-center">
      <p className="text-muted-foreground">No data available</p>
    </Card>
  );
}
```

---

## Performance Optimization

### Code Splitting

Next.js automatically code-splits by route.

### Dynamic Imports

For large components:
```typescript
import dynamic from 'next/dynamic';

const HeavyChart = dynamic(() => import('./HeavyChart'), {
  loading: () => <p>Loading chart...</p>
});
```

### Memoization

For expensive calculations:
```typescript
import { useMemo } from 'react';

const sortedData = useMemo(() => {
  return data.sort((a, b) => b.score - a.score);
}, [data]);
```

---

## Troubleshooting

### Build Errors

```bash
# Clear cache
rm -rf .next node_modules
npm install
npm run build
```

### API Connection Issues

1. Check API is running on port 8000
2. Verify CORS is configured in API
3. Check browser console for errors

### TypeScript Errors

```bash
# Check types
npx tsc --noEmit
```

---

## Dependencies

Key packages (see `package.json` for full list):

- **next**: 15.0.2
- **react**: 19.0.0-rc
- **typescript**: ^5
- **tailwindcss**: ^3.4.1
- **recharts**: ^2.12.7
- **lucide-react**: ^0.294.0
- **@radix-ui/react-**: Various UI primitives

---

**Last Updated:** November 2024
