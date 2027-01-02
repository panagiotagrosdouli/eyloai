import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import {
  normalizeProjectMissionTasks,
  projectMissionCacheKey,
  projectMissionCompletionKey,
  projectMissionProgressKey,
  readProjectMissionCache,
  readProjectMissionProgress,
} from '@/lib/eyra-project-mission.mjs';
import {
  Zap, Loader2, CheckCircle2, Clock, ChevronDown, ChevronUp,
  BookOpen, FileText, Users, Search, Edit3, AlertCircle, RefreshCw
} from 'lucide-react';

const TASK_TYPES = {
  read:     { icon: BookOpen, emoji: '📖', color: 'border-blue-500/20 bg-blue-500/5 text-blue-400' },
  write:    { icon: Edit3,    emoji: '✍️', color: 'border-sky-500/20 bg-sky-500/5 text-sky-400' },
  discover: { icon: Search,   emoji: '🔭', color: 'border-primary/20 bg-primary/5 text-primary' },
  connect:  { icon: Users,    emoji: '🤝', color: 'border-green-500/20 bg-green-500/5 text-green-400' },
  review:   { icon: FileText, emoji: '🎯', color: 'border-amber-500/20 bg-amber-500/5 text-amber-400' },
  admin:    { icon: AlertCircle, emoji: '📋', color: 'border-rose-500/20 bg-rose-500/5 text-rose-400' },
};

function ProjectMissions({ ownerId, project, globalCompleted, onToggle }) {
  const [tasks, setTasks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState(false);

  const projectRevision = JSON.stringify([
    project.updated_date ?? '', project.title, project.goal, project.description,
    project.status, project.milestones, project.tasks,
  ]);
  const cacheKey = projectMissionCacheKey(ownerId, project.id, new Date(), projectRevision);
  const requestGeneration = useRef(0);
  const activeRequestRef = useRef(null);

  useEffect(() => {
    const generation = ++requestGeneration.current;
    setTasks(null);
    setError('');
    setLoading(false);
    if (cacheKey) {
      try {
        const cached = readProjectMissionCache(localStorage.getItem(cacheKey));
        if (cached) setTasks(cached);
      } catch {
        // Cached suggestions are optional; the researcher can still generate a fresh list.
      }
    }
    return () => {
      requestGeneration.current += 1;
      activeRequestRef.current?.abort();
      activeRequestRef.current = null;
    };
  }, [cacheKey]);

  const generate = async () => {
    if (!ownerId) {
      setError('Your workspace owner could not be confirmed. Reload your workspace before generating tasks.');
      return;
    }
    const generation = ++requestGeneration.current;
    activeRequestRef.current?.abort();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    setLoading(true);
    setError('');

    try {
      let savedPapers = [];
      try {
        savedPapers = await base44.entities.SavedPaper.list('-created_date', 10, ownerId);
      } catch (failure) {
        if (failure?.code === 'ENTITY_OWNER_CHANGED' || failure?.code === 'ENTITY_OWNER_MISMATCH') return;
        // Project fields remain enough to generate a useful first task list.
      }
      if (generation !== requestGeneration.current || controller.signal.aborted) return;

      const paperContext = savedPapers.length > 0
        ? `\nSaved papers in library (use these for specific read tasks):\n${savedPapers.slice(0, 5).map(p => `- "${p.title}" by ${p.authors || 'Unknown'} (${p.year || ''})`).join('\n')}`
        : '';

      const result = await base44.integrations.Core.InvokeLLM({
        prompt: `You are EYRA. Break down this active research project into 4-5 specific, actionable tasks that the researcher can choose to complete today.

Project: "${project.title}"
Goal: "${project.goal || ''}"
Description: "${project.description || ''}"
Status: "${project.status}"
Milestones: "${project.milestones || 'Not defined'}"
Tasks so far: "${project.tasks || 'None'}"
${paperContext}

Generate a mix of task types. If there are saved papers above, include a specific "read" task referencing an actual paper title. All tasks must be:
- Specific to THIS project and real data above (not generic)
- Completable in 15-45 minutes
- Immediately actionable

Return JSON array "tasks":
[{ task: string, type: "read"|"write"|"discover"|"connect"|"review"|"admin", minutes: number, project_area: string }]`,
        response_json_schema: {
          type: 'object',
          properties: {
            tasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  task: { type: 'string' },
                  type: { type: 'string' },
                  minutes: { type: 'number' },
                  project_area: { type: 'string' },
                },
              }
            },
          },
        },
        signal: controller.signal,
      });
      const nextTasks = normalizeProjectMissionTasks(result);
      if (generation !== requestGeneration.current || controller.signal.aborted) return;
      setTasks(nextTasks);
      if (cacheKey) {
        try { localStorage.setItem(cacheKey, JSON.stringify(nextTasks)); } catch {
          // Keep generated tasks available in this session if browser storage is unavailable.
        }
      }
    } catch {
      if (generation === requestGeneration.current) {
        setTasks(null);
        setError('EYRA could not create a valid task list. Check the AI service and try again.');
      }
    } finally {
      if (activeRequestRef.current === controller) activeRequestRef.current = null;
      if (generation === requestGeneration.current) setLoading(false);
    }
  };

  const refresh = () => {
    if (cacheKey) {
      try { localStorage.removeItem(cacheKey); } catch {
        // A fresh in-memory result is still useful when storage is unavailable.
      }
    }
    setTasks(null);
    generate();
  };

  const taskKeys = tasks?.map((task, index) => projectMissionCompletionKey(project.id, task, index)) || [];
  const completedCount = taskKeys.filter(key => key && globalCompleted[key]).length;
  const totalCount = tasks?.length || 0;
  const allDone = completedCount === totalCount && totalCount > 0;

  return (
    <div className={`rounded-xl border overflow-hidden transition-all ${allDone ? 'border-green-500/25 bg-green-500/5' : 'border-border bg-card'}`}>
      {/* Project header */}
      <div
        className="flex items-center gap-3 px-4 py-3"
      >
        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
          project.status === 'active' ? 'bg-green-400' :
          project.status === 'paused' ? 'bg-amber-400' : 'bg-muted-foreground/40'
        }`} />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-foreground truncate">{project.title}</p>
          {!loading && tasks && (
            <p className="text-[10px] text-muted-foreground">
              {allDone ? '✅ All done today!' : `${completedCount}/${totalCount} tasks completed`}
            </p>
          )}
        </div>
        {/* Progress dots */}
        {!loading && tasks && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {tasks.map((_, i) => (
              <div key={i} className={`w-1.5 h-1.5 rounded-full transition-all ${globalCompleted[taskKeys[i]] ? 'bg-green-400' : 'bg-border'}`} />
            ))}
          </div>
        )}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {!loading && tasks && (
            <button
              type="button"
              aria-label={`Regenerate tasks for ${project.title}`}
              onClick={e => { e.stopPropagation(); refresh(); }}
              className="p-1 rounded hover:bg-secondary text-muted-foreground transition-colors"
              title="Regenerate tasks"
            >
              <RefreshCw size={11} />
            </button>
          )}
          <Link
            to={`/projects/${project.id}`}
            onClick={e => e.stopPropagation()}
            className="text-[10px] text-primary hover:underline font-medium"
          >
            Open
          </Link>
          <button type="button" onClick={() => setCollapsed(value => !value)} aria-expanded={!collapsed} aria-label={`${collapsed ? 'Show' : 'Hide'} tasks for ${project.title}`} className="rounded p-1 text-muted-foreground hover:bg-secondary">
            {collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
          </button>
        </div>
      </div>

      {/* Tasks */}
      {!collapsed && (
        <div className="px-4 pb-3 space-y-1.5 border-t border-border/40 pt-3">
          {loading ? (
            <div className="flex items-center gap-2 py-3">
              <Loader2 size={12} className="animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">EYRA is generating tasks for this project...</span>
            </div>
          ) : !tasks ? (
            <div className="rounded-xl border border-dashed border-border p-4 text-center">
              <p className="text-xs text-muted-foreground">Generate a short task list when you are ready. EYRA will use this project and your saved papers.</p>
              {error && <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">{error}</p>}
              <button type="button" disabled={loading || !ownerId} onClick={generate} className="mt-3 min-h-10 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">{error ? 'Retry today’s tasks' : 'Generate today’s tasks'}</button>
            </div>
          ) : tasks.map((task, i) => {
            const key = taskKeys[i];
            const done = !!globalCompleted[key];
            const cfg = TASK_TYPES[task.type] || TASK_TYPES.review;
            return (
              <button
                type="button"
                key={i}
                aria-pressed={done}
                onClick={() => onToggle(key)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                  done ? 'opacity-40 border-border/30 bg-transparent' : `${cfg.color} hover:opacity-90`
                }`}
              >
                <span className="text-base flex-shrink-0">{cfg.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-medium leading-snug ${done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                    {task.task}
                  </p>
                  {task.project_area && (
                    <p className="text-[10px] text-muted-foreground mt-0.5">{task.project_area}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                    <Clock size={9} /> {task.minutes}m
                  </span>
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-all flex-shrink-0 ${
                    done ? 'bg-green-400 border-green-400' : 'border-current opacity-40'
                  }`}>
                    {done && <CheckCircle2 size={9} className="text-white" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DailyMissions({ projects, ownerId }) {
  const [collapsed, setCollapsed] = useState(false);
  const storageKey = projectMissionProgressKey(ownerId, new Date());
  const [completionState, setCompletionState] = useState({ storageKey: null, values: {} });
  const completed = completionState.storageKey === storageKey ? completionState.values : {};

  useEffect(() => {
    if (!storageKey) {
      setCompletionState({ storageKey: null, values: {} });
      return;
    }
    try { setCompletionState({ storageKey, values: readProjectMissionProgress(localStorage.getItem(storageKey)) }); } catch {
      // Task completion remains usable in memory while local storage is unavailable.
      setCompletionState({ storageKey, values: {} });
    }
  }, [storageKey]);

  const toggleTask = (key) => {
    const next = { ...completed, [key]: !completed[key] };
    setCompletionState({ storageKey, values: next });
    if (storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {
        // Preserve the current in-memory progress when storage is unavailable.
      }
    }
  };

  const activeProjects = projects?.filter(p => p.status === 'active' || p.status === 'planning') || [];

  if (activeProjects.length === 0) return null;

  const doneCount = Object.values(completed).filter(Boolean).length;

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {/* Section header */}
      <div
        className="flex items-center gap-3 px-5 py-4"
      >
        <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <Zap size={15} className="text-primary" />
        </div>
        <div className="flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60 mb-0.5">Daily Missions</p>
          <p className="text-sm font-semibold text-foreground">
            EYRA-generated tasks from your active projects
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
            {doneCount} done today
          </span>
          <button type="button" onClick={() => setCollapsed(value => !value)} aria-expanded={!collapsed} aria-label={collapsed ? 'Show daily missions' : 'Hide daily missions'} className="rounded p-1 text-muted-foreground hover:bg-secondary">
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="px-4 pb-4 space-y-3 border-t border-border/40 pt-3">
          {!ownerId && <p role="status" className="text-xs text-muted-foreground">Task generation is unavailable until your workspace owner is verified. Reload your workspace and try again.</p>}
          <p className="text-[11px] text-muted-foreground px-1">
            Generate tasks only when you need them. A successful list is kept on this device for the day.
          </p>
          {activeProjects.map(project => (
            <ProjectMissions
              key={project.id}
              ownerId={ownerId}
              project={project}
              globalCompleted={completed}
              onToggle={toggleTask}
            />
          ))}
        </div>
      )}
    </div>
  );
}
