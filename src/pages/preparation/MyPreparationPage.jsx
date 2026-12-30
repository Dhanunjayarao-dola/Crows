import { useEffect, useState } from 'react';
import { useStudyDate } from '../../lib/studyDate';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Circle, Plus, Target } from 'lucide-react';
import {
  EXAMS,
  SUBJECTS,
  getExamBySlug,
  getSubjectBySlug,
} from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { LearningConnections } from '../learning/HourlyPages';
import {
  createPreparationTarget,
  createPreparationTask,
  listPreparationData,
  updatePreparationTask,
  getCreatorProfile,
} from '../../lib/dataAdapter';
import { Alert, Badge, Button, Card, EmptyState, Input, Select, Textarea } from '../../components/ui/Primitives';

export function MyPreparationPage() {
  const { user, hasRole } = useAuth();
  const today = useStudyDate();
  const [allDates, setAllDates] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [searchParams] = useSearchParams();

  const [tasks, setTasks] = useState([]);
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Task form
  const [title, setTitle] = useState('');
  const [examSlug, setExamSlug] = useState(user?.targetExamSlugs?.[0] || 'rrb-je');
  const [subjectSlug, setSubjectSlug] = useState(
    searchParams.get('subject') || user?.targetSubjectSlugs?.[0] || 'network-theory'
  );
  const [plannedMinutes, setPlannedMinutes] = useState(60);
  const [notes, setNotes] = useState('');
  const [isPublic, setIsPublic] = useState(false);

  // Target form
  const [targetTitle, setTargetTitle] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [targetType, setTargetType] = useState('syllabus');

  async function loadData() {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [data, creator] = await Promise.all([
        listPreparationData(user.id),
        user.roles.includes('individual_creator') ? getCreatorProfile(user.id) : null,
      ]);
      setCanShare(creator?.preparationMode === 'public');
      setTasks(data.tasks);
      setTargets(data.targets);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function handleAddTask(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await createPreparationTask(user.id, {
        title,
        examSlug,
        subjectSlug,
        plannedMinutes,
        notes,
        isPublic: canShare && isPublic,
      });
      setAllDates(false);
      setIsPublic(false);
      setTasks((prev) => [created, ...prev]);
      setTitle('');
      setNotes('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAddTarget(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await createPreparationTarget(user.id, {
        title: targetTitle,
        examSlug,
        subjectSlug,
        targetDate,
        targetType,
      });
      setTargets((prev) => [...prev, created]);
      setTargetTitle('');
      setTargetDate('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function changeTask(task, patch) {
    setError('');
    try {
      await updatePreparationTask(user.id, task.id, patch);
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, ...patch } : t));
    } catch (err) {
      setError(err.message);
    }
  }

  function handleCycleStatus(task) {
    const order = ['pending', 'in_progress', 'completed'];
    return changeTask(task, { status: order[(order.indexOf(task.status) + 1) % order.length] });
  }

  function handleLogMinutes(task, delta) {
    return changeTask(task, { recordedMinutes: Math.max(0, (task.recordedMinutes || 0) + delta) });
  }

  const daily = tasks.filter(task => task.taskDate === today && task.scheduleState !== 'cancelled');
  const visibleTasks = allDates ? [...tasks].sort((a, b) => b.taskDate.localeCompare(a.taskDate)) : daily;
  const totalPlanned = daily.reduce((acc, t) => acc + (t.plannedMinutes || 0), 0);
  const totalRecorded = daily.reduce((acc, t) => acc + (t.recordedMinutes || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--crow-border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">My Preparation</h1>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            Today · {today} IST · Study notes and exam milestones
          </p>
          <Link to="/preparation/calendar" className="mt-2 inline-block text-sm font-medium text-[var(--crow-accent-lavender)] underline">
            Open Preparation Calendar
          </Link>
          <Link to="/preparation/analytics" className="ml-4 inline-block text-sm font-medium text-[var(--crow-accent-lavender)] underline">
            Preparation analytics
          </Link>
          <Link to="/study" className="ml-4 inline-block text-sm font-medium text-[var(--crow-accent-lavender)] underline">
            Study Workspace
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="accent">Today recorded: {totalRecorded} min</Badge>
          <Badge>Planned: {totalPlanned} min</Badge>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      <LearningConnections upcoming />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Add Task + Task List */}
        <div className="lg:col-span-8 space-y-5">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
              Add Today’s Study Task
            </h2>
            <form onSubmit={handleAddTask} className="space-y-3.5">
              <Input
                id="prep-task-title"
                label="Topic / Task Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Network Theory — Two-Port Z & Y parameters + 25 PYQs"
                required
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  id="prep-task-exam"
                  label="Examination"
                  value={examSlug}
                  onChange={(e) => setExamSlug(e.target.value)}
                  options={EXAMS.map((e) => ({ value: e.slug, label: e.name }))}
                />
                <Select
                  id="prep-task-subject"
                  label="Subject"
                  value={subjectSlug}
                  onChange={(e) => setSubjectSlug(e.target.value)}
                  options={SUBJECTS.map((s) => ({ value: s.slug, label: s.name }))}
                />
                <Input
                  id="prep-task-mins"
                  label="Planned Duration (min)"
                  type="number"
                  min={15}
                  step={15}
                  value={plannedMinutes}
                  onChange={(e) => setPlannedMinutes(e.target.value)}
                />
              </div>
              <Textarea
                id="prep-task-notes"
                label="Preparation Notes (Private by default)"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key concepts, mistakes to revisit, or PYQ sources..."
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                {canShare ? (
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--crow-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                    />
                    Share title, date, exam, subject and status on my creator profile
                  </label>
                ) : (
                  <span className="text-xs text-[var(--crow-text-muted)]">
                    {hasRole('individual_creator') ? 'Switch to Public Mode in Creator Space to share selected tasks.' : 'Student tasks are private to your account.'}
                  </span>
                )}
                <Button type="submit" size="sm">
                  <Plus className="h-3.5 w-3.5" />
                  Add Task
                </Button>
              </div>
            </form>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{allDates ? 'All study records' : 'Today’s study tasks'}</h2>
              <Button size="sm" variant="secondary" onClick={() => setAllDates(!allDates)}>
                {allDates ? 'Show today' : 'All dates'}
              </Button>
            </div>
            {loading ? (
              <p className="text-xs text-[var(--crow-text-muted)]">Loading tasks...</p>
            ) : visibleTasks.length === 0 ? (
              <EmptyState
                title={allDates ? 'No tasks added yet' : 'No tasks for today'}
                description="Use the form above to plan today’s subjects and topics."
              />
            ) : (
              <div className="space-y-2.5">
                {visibleTasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <button disabled={task.scheduleState === 'cancelled'}
                          type="button"
                          onClick={() => handleCycleStatus(task)}
                          className="mt-0.5 text-[var(--crow-accent-lavender)] cursor-pointer"
                          title="Cycle status (pending -> in progress -> completed)"
                        >
                          {task.status === 'completed' ? (
                            <CheckCircle2 className="h-4 w-4 text-[var(--crow-success)]" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <div>
                          <p className="text-sm font-medium text-[var(--crow-text-primary)]">
                            {task.title}
                          </p>
                          <p className="text-xs text-[var(--crow-text-muted)]">
                            {getExamBySlug(task.examSlug)?.name} ·{' '}
                            {getSubjectBySlug(task.subjectSlug)?.name} · {task.taskDate}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {hasRole('individual_creator') && !task.requestKey && !task.timetableRuleId && task.scheduleState !== 'cancelled' && (canShare || task.isPublic) && (
                          <button type="button" className="text-xs underline cursor-pointer"
                            onClick={() => changeTask(task, { isPublic: !task.isPublic })}>
                            {task.isPublic ? 'Remove from shared selection' : 'Share on creator profile'}
                          </button>
                        )}
                        <Badge tone={task.status === 'completed' ? 'success' : 'neutral'}>
                          {task.scheduleState === 'cancelled' ? 'cancelled' : task.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>

                    {task.notes && (
                      <p className="pl-6 text-xs text-[var(--crow-text-secondary)]">{task.notes}</p>
                    )}

                    <div className="pl-6 flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-[var(--crow-text-muted)]">
                        Manual log: {task.recordedMinutes} / {task.plannedMinutes} min
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm" disabled={task.scheduleState === 'cancelled'}
                          variant="secondary"
                          onClick={() => handleLogMinutes(task, 15)}
                        >
                          +15m
                        </Button>
                        <Button
                          size="sm" disabled={task.scheduleState === 'cancelled'}
                          variant="secondary"
                          onClick={() => handleLogMinutes(task, 30)}
                        >
                          +30m
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Upcoming Targets */}
        <div className="lg:col-span-4 space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
              <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                Preparation Targets
              </h2>
            </div>

            <form onSubmit={handleAddTarget} className="space-y-3">
              <Input
                id="target-title"
                label="Milestone Title"
                value={targetTitle}
                onChange={(e) => setTargetTitle(e.target.value)}
                placeholder="e.g. Complete 150 SSC JE PYQs"
                required
              />
              <Input
                id="target-date"
                label="Target Date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                required
              />
              <Select
                id="target-type"
                label="Category"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value)}
                options={[
                  { value: 'syllabus', label: 'Syllabus Completion' },
                  { value: 'revision', label: 'Revision Cycle' },
                  { value: 'pyq', label: 'PYQ Target' },
                  { value: 'exam_date', label: 'Examination Date' },
                  { value: 'milestone', label: 'Custom Milestone' },
                ]}
              />
              <Button type="submit" size="sm" className="w-full">
                Save Target
              </Button>
            </form>

            <div className="space-y-2 pt-2 border-t border-[var(--crow-border)]">
              {targets.map((tg) => (
                <div
                  key={tg.id}
                  className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-2.5 text-xs"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-[var(--crow-text-primary)]">{tg.title}</span>
                    <Badge>{tg.targetType}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--crow-text-muted)]">
                    Due: {tg.targetDate}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
