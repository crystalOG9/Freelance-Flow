import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, Clock, Play, Square, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../services/api';

function formatDuration(totalSec) {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [
    hrs.toString().padStart(2, '0'),
    mins.toString().padStart(2, '0'),
    secs.toString().padStart(2, '0'),
  ].join(':');
}

export default function Stopwatch({ refreshTrigger = 0, onTimerStopped }) {
  const [activeTimer, setActiveTimer] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const timerIntervalRef = useRef(null);
  const projectSelectId = useId();

  const syncStopwatch = useCallback(async () => {
    try {
      const [projData, activeData] = await Promise.all([
        apiRequest('/projects'),
        apiRequest('/time-logs/active'),
      ]);
      const list = Array.isArray(projData) ? projData : [];
      setProjects(list);
      if (list.length > 0) {
        setSelectedProjectId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0].id));
      } else {
        setSelectedProjectId('');
      }

      if (activeData) {
        setActiveTimer(activeData);
        localStorage.setItem(
          'freelanceflow_timer',
          JSON.stringify({
            id: activeData.id,
            projectId: activeData.project_id,
            startedAt: activeData.started_at,
          })
        );
      } else {
        localStorage.removeItem('freelanceflow_timer');
        setActiveTimer(null);
      }
    } catch (err) {
      console.error('Failed to sync stopwatch', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!active) return;
      await syncStopwatch();
    }
    init();

    const handleExternalSync = () => {
      syncStopwatch();
    };
    window.addEventListener('ff:time-logs-changed', handleExternalSync);
    return () => {
      active = false;
      window.removeEventListener('ff:time-logs-changed', handleExternalSync);
    };
  }, [refreshTrigger, syncStopwatch]);

  useEffect(() => {
    if (!activeTimer || !activeTimer.started_at) {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      return undefined;
    }

    const calculateElapsed = () => {
      const startMs = new Date(activeTimer.started_at).getTime();
      const nowMs = Date.now();
      setElapsedSeconds(Math.max(0, Math.floor((nowMs - startMs) / 1000)));
    };

    calculateElapsed();
    timerIntervalRef.current = setInterval(calculateElapsed, 1000);

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [activeTimer]);

  const handleStart = async () => {
    if (!selectedProjectId) {
      setError('Select a project first');
      return;
    }
    setError(null);
    setLoading(true);

    try {
      const data = await apiRequest('/time-logs/start', {
        method: 'POST',
        body: JSON.stringify({ projectId: selectedProjectId }),
      });
      setActiveTimer(data);
      localStorage.setItem(
        'freelanceflow_timer',
        JSON.stringify({
          id: data.id,
          projectId: data.project_id,
          startedAt: data.started_at,
        })
      );
      window.dispatchEvent(new CustomEvent('ff:time-logs-changed'));
    } catch (err) {
      setError(err.message || 'Failed to start timer');
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setError(null);
    setLoading(true);

    try {
      await apiRequest('/time-logs/stop', {
        method: 'POST',
        body: JSON.stringify({ id: activeTimer?.id }),
      });
      localStorage.removeItem('freelanceflow_timer');
      setActiveTimer(null);
      setElapsedSeconds(0);
      window.dispatchEvent(new CustomEvent('ff:time-logs-changed'));
      if (onTimerStopped) onTimerStopped();
    } catch (err) {
      setError(err.message || 'Failed to stop timer');
    } finally {
      setLoading(false);
    }
  };

  const displaySeconds = activeTimer ? elapsedSeconds : 0;

  return (
    <div
      className={`relative flex items-center gap-2 rounded-xl px-2.5 sm:px-3 py-1.5 border transition-[background-color,border-color,box-shadow] duration-200 max-w-full ${
        activeTimer
          ? 'bg-[var(--ff-coral-tint)] border-[var(--ff-peach-border)]'
          : 'bg-[var(--ff-cloud)] border-[var(--ff-border)]'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {activeTimer ? (
          <motion.div
            key="stopwatch-running"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-2 sm:gap-3 min-w-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--ff-coral)] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--ff-coral-active)]" />
              </span>
              <div className="flex items-baseline sm:flex-col gap-2 sm:gap-0 min-w-0">
                <span className="hidden sm:block text-[11px] font-semibold text-[var(--ff-graphite-muted)] truncate max-w-[140px]">
                  {activeTimer.project_title || 'Active Project'}
                </span>
                <span className="font-mono-num text-xs sm:text-sm font-bold text-[var(--ff-graphite)] leading-tight">
                  {formatDuration(displaySeconds)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStop}
              disabled={loading}
              className="inline-flex items-center gap-1.5 bg-[var(--ff-graphite)] hover:bg-[var(--ff-graphite-deep)] text-[var(--ff-white)] font-semibold text-xs px-2.5 sm:px-3 py-1.5 rounded-lg transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-55 shrink-0"
            >
              <Square className="w-3 h-3 fill-current text-[var(--ff-coral)]" aria-hidden="true" />
              <span>Stop</span>
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="stopwatch-idle"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-1.5 sm:gap-2 min-w-0"
          >
            <Clock
              className="w-3.5 h-3.5 text-[var(--ff-graphite-subtle)] hidden sm:block shrink-0"
              aria-hidden="true"
            />
            <select
              id={projectSelectId}
              name="stopwatchProjectId"
              aria-label="Select project for stopwatch"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              disabled={projects.length === 0}
              className="ff-input text-xs font-medium rounded-lg px-2 sm:px-2.5 py-1.5 max-w-[112px] sm:max-w-[185px] truncate bg-[var(--ff-white)]"
            >
              {projects.length === 0 ? (
                <option value="">No projects</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={handleStart}
              disabled={loading || projects.length === 0}
              className="ff-btn-primary inline-flex items-center gap-1 disabled:opacity-50 font-semibold text-xs px-2.5 sm:px-3 py-1.5 rounded-lg cursor-pointer shrink-0 active:scale-[0.97]"
            >
              <Play className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Start</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="alert"
            className="absolute top-12 right-0 bg-[var(--ff-danger-bg)] border border-[var(--ff-danger-border)] text-[var(--ff-danger)] px-3 py-1.5 rounded-xl text-xs font-medium shadow-[var(--ff-shadow-toast)] flex items-center gap-1.5 z-50 whitespace-nowrap"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss timer error"
              className="ml-1 p-0.5 hover:opacity-75 rounded cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
