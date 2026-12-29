import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { getModelById } from '../../config/models.registry.ts';
import type { ComfyNode } from '../../lib/studioTypes.ts';
import { useSuperStudioStore } from '../../stores/useSuperStudioStore.ts';

function parseGraphToNodes(jsonText: string): ComfyNode[] {
  try {
    const parsed = JSON.parse(jsonText) as Record<
      string,
      { class_type?: string; inputs?: Record<string, unknown>; _meta?: { title?: string } }
    >;
    const entries = Object.entries(parsed);
    return entries.map(([id, def], index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      return {
        id,
        title: def._meta?.title || def.class_type || `Uzel ${id}`,
        classType: def.class_type || 'Unknown',
        x: 36 + col * 240,
        y: 36 + row * 145,
        inputs: (def.inputs as ComfyNode['inputs']) || {},
      };
    });
  } catch {
    return [];
  }
}

export function NodeGraphStudio() {
  const activeModelId = useSuperStudioStore((s) => s.activeModelId);
  const customWorkflowJson = useSuperStudioStore((s) => s.customWorkflowJson);
  const setCustomWorkflowJson = useSuperStudioStore((s) => s.setCustomWorkflowJson);
  const loadWorkflowForModel = useSuperStudioStore((s) => s.loadWorkflowForModel);
  const submitGeneration = useSuperStudioStore((s) => s.submitGeneration);
  const generating = useSuperStudioStore((s) => s.generating);

  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffset = useRef({ dx: 0, dy: 0 });
  const [jsonError, setJsonError] = useState<string | null>(null);

  const model = getModelById(activeModelId);

  useEffect(() => {
    if (!customWorkflowJson) {
      void loadWorkflowForModel(activeModelId);
    }
  }, [activeModelId, customWorkflowJson, loadWorkflowForModel]);

  const baseNodes = useMemo(() => parseGraphToNodes(customWorkflowJson), [customWorkflowJson]);

  const nodes = useMemo(
    () =>
      baseNodes.map((n) => ({
        ...n,
        x: positions[n.id]?.x ?? n.x,
        y: positions[n.id]?.y ?? n.y,
      })),
    [baseNodes, positions]
  );

  const edges = useMemo(() => {
    const out: Array<{ key: string; x1: number; y1: number; x2: number; y2: number }> = [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const target of nodes) {
      for (const [inputName, value] of Object.entries(target.inputs)) {
        if (Array.isArray(value) && typeof value[0] === 'string') {
          const source = byId.get(value[0]);
          if (source) {
            out.push({
              key: `${source.id}->${target.id}:${inputName}`,
              x1: source.x + 196,
              y1: source.y + 44,
              x2: target.x,
              y2: target.y + 44,
            });
          }
        }
      }
    }
    return out;
  }, [nodes]);

  const handleRunGraph = () => {
    try {
      const parsed = JSON.parse(customWorkflowJson) as Record<string, unknown>;
      setJsonError(null);
      void submitGeneration({ mode: 'graph', customWorkflow: parsed });
    } catch {
      setJsonError('Před spuštěním opravte prosím syntaktickou chybu v JSON.');
    }
  };

  return (
    <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 lg:overflow-hidden">
      <section
        className="relative min-h-[420px] overflow-auto bg-[#0B0D10] lg:col-span-8"
        style={{
          backgroundImage:
            'radial-gradient(rgba(113,113,122,0.22) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
        onPointerMove={(e) => {
          if (!draggingId) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setPositions((prev) => ({
            ...prev,
            [draggingId]: {
              x: Math.max(
                12,
                e.clientX - rect.left + e.currentTarget.scrollLeft - dragOffset.current.dx
              ),
              y: Math.max(
                12,
                e.clientY - rect.top + e.currentTarget.scrollTop - dragOffset.current.dy
              ),
            },
          }));
        }}
        onPointerUp={() => setDraggingId(null)}
      >
        <div className="relative h-[720px] w-[820px]">
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            {edges.map((edge) => {
              const cx = (edge.x1 + edge.x2) / 2;
              return (
                <path
                  key={edge.key}
                  d={`M ${edge.x1} ${edge.y1} C ${cx} ${edge.y1}, ${cx} ${edge.y2}, ${edge.x2} ${edge.y2}`}
                  fill="none"
                  stroke="#E59A3D"
                  strokeOpacity={0.55}
                  strokeWidth={1.75}
                />
              );
            })}
          </svg>

          {nodes.map((node) => (
            <div
              key={node.id}
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                dragOffset.current = {
                  dx: e.clientX - rect.left,
                  dy: e.clientY - rect.top,
                };
                setDraggingId(node.id);
              }}
              style={{ transform: `translate(${node.x}px, ${node.y}px)` }}
              className="absolute left-0 top-0 w-[196px] cursor-grab select-none border border-zinc-700/90 bg-[#141820] active:cursor-grabbing"
            >
              <div className="border-b border-zinc-800 px-3 py-2">
                <div className="truncate text-xs font-semibold text-zinc-100">
                  {node.title}
                </div>
                <div className="truncate font-mono text-[10px] text-zinc-500">
                  #{node.id} · {node.classType}
                </div>
              </div>
              <div className="space-y-1 px-3 py-2 font-mono text-[10px] text-zinc-400">
                {Object.entries(node.inputs)
                  .slice(0, 3)
                  .map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="truncate text-zinc-500">{k}</span>
                      <span className="truncate text-zinc-300">
                        {Array.isArray(v) ? `→ #${v[0]}` : String(v).slice(0, 14)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="flex flex-col border-t border-zinc-800/80 bg-[#0F1217] lg:col-span-4 lg:border-l lg:border-t-0">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-zinc-100">
              ComfyUI Pipeline JSON
            </h2>
            <p className="truncate text-xs text-zinc-500">
              {model?.comfyWorkflowTemplatePath || 'workflows/flux_t2i.json'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPositions({});
                void loadWorkflowForModel(activeModelId);
              }}
              aria-label="Obnovit workflow"
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={handleRunGraph}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Play className="h-3 w-3 fill-current" />
              Spustit graf
            </button>
          </div>
        </div>
        {jsonError && (
          <div className="border-b border-red-900/60 bg-red-950/40 px-4 py-2 text-xs text-red-300">
            {jsonError}
          </div>
        )}
        <textarea
          value={customWorkflowJson}
          onChange={(e) => {
            setCustomWorkflowJson(e.target.value);
            setJsonError(null);
          }}
          spellCheck={false}
          aria-label="Editor ComfyUI workflow JSON"
          className="flex-1 resize-none bg-[#0B0D10] p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:outline-none"
        />
      </aside>
    </div>
  );
}
