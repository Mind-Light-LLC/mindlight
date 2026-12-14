import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Sparkles } from 'lucide-react';
import { InlineDateInput, EditableTask, AddTaskInput } from '../TimelineControls';
import { computeDuration } from './helpers';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

interface PhaseExpandedContentProps {
  phase: any;
  status: string;
  taskProgress: number;
  editingTaskId: any;
  setEditingTaskId: (id: any) => void;
  handleToggleTask: (taskId: any) => void;
  handleEditTask: (taskId: any, newLabel: string) => void;
  handleDeleteTask: (taskId: any) => void;
  handleAddTask: (label: string) => void;
  onUpdatePhase: (id: any, patch: any) => void;
}

const PhaseExpandedContent = ({
  phase,
  status,
  taskProgress,
  editingTaskId,
  setEditingTaskId,
  handleToggleTask,
  handleEditTask,
  handleDeleteTask,
  handleAddTask,
  onUpdatePhase,
}: PhaseExpandedContentProps) => {
  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      style={{ overflow: 'hidden' }}
    >
      <div
        style={{
          padding: '1.25rem 1.35rem 1.5rem',
          ...accentGlass('#2563EB'),
          borderTop: '1px solid rgba(0,0,0,0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
        }}
      >
        <p
          style={{
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-muted, #777)',
            margin: 0,
            lineHeight: '1.5',
            fontStyle: 'italic',
          }}
        >
          {phase.description}
        </p>

        {/* Date Row */}
        <div
          role="presentation"
          onClick={(e) => e.stopPropagation()}
          style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}
        >
          <InlineDateInput
            label="Start Date"
            value={phase.startDate}
            onChange={(val) => onUpdatePhase(phase.id, { startDate: val })}
          />
          <InlineDateInput
            label="End Date"
            value={phase.endDate}
            onChange={(val) => onUpdatePhase(phase.id, { endDate: val })}
          />
          <div style={{ flex: 1, minWidth: '120px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.6rem',
                fontWeight: '800',
                color: '#999',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: '0.35rem',
              }}
            >
              Duration
            </label>
            <div
              style={{
                padding: '0.5rem 0.65rem',
                ...neutralGlass(),
                border: '1.5px solid rgba(0,0,0,0.08)',
                borderRadius: '10px',
                fontSize: '0.8rem',
                fontWeight: '600',
                color: 'var(--ml-color-text-muted, #666)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <Clock size={14} color="var(--ml-color-text-muted, #bbb)" />
              {computeDuration(phase.startDate, phase.endDate) || phase.duration}
            </div>
          </div>
        </div>

        {/* Tasks */}
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.75rem',
            }}
          >
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: '800',
                color: '#999',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
              }}
            >
              Action Items
            </span>
            <span
              style={{
                fontSize: '0.65rem',
                fontWeight: '800',
                color:
                  taskProgress === 1
                    ? 'var(--ml-color-status-success, #22c55e)'
                    : 'var(--ml-color-text-muted, #bbb)',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
              }}
            >
              {Math.round(taskProgress * 100)}% Complete
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <AnimatePresence mode="popLayout">
              {phase.tasks.map((task) => (
                <EditableTask
                  key={task.id}
                  task={task}
                  onToggle={handleToggleTask}
                  onEdit={handleEditTask}
                  onDelete={handleDeleteTask}
                  isEditing={editingTaskId === task.id}
                  onStartEdit={(id) => setEditingTaskId(id)}
                  onCancelEdit={() => setEditingTaskId(null)}
                />
              ))}
            </AnimatePresence>
            <AddTaskInput onAdd={handleAddTask} />
          </div>
        </div>

        {taskProgress === 1 && status === 'active' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              padding: '1rem 1.25rem',
              background: 'linear-gradient(135deg, rgba(34,197,94,0.08), rgba(16,163,74,0.04))',
              borderRadius: '14px',
              textAlign: 'center',
              border: '1.5px dashed rgba(34,197,94,0.25)',
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: '0.82rem',
                color: '#16a34a',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
              }}
            >
              <Sparkles size={16} /> Phase Complete — Ready to advance!
            </p>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
};

export default PhaseExpandedContent;
