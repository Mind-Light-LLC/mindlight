import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers } from 'lucide-react';
import { ICON_MAP } from './phase-card/helpers';
import PhaseCardHeader from './phase-card/PhaseCardHeader';
import PhaseExpandedContent from './phase-card/PhaseExpandedContent';
import { neutralGlass } from '@styles/accentGlass';

const PhaseCard = ({ phase, index, status, isExpanded, onToggleExpand, onUpdatePhase }) => {
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(phase.name);
  const nameInputRef = useRef(null);

  const Icon = ICON_MAP[phase.icon] || Layers;
  const completedCount = phase.tasks.filter((t) => t.completed).length;
  const totalCount = phase.tasks.length;
  const taskProgress = totalCount > 0 ? completedCount / totalCount : 0;

  const colors = (() => {
    switch (status) {
      case 'completed':
        return { bg: 'rgba(34,197,94,0.06)', color: '#22c55e', border: 'rgba(34,197,94,0.2)' };
      case 'active':
        return {
          bg: 'rgba(37, 99, 235,0.06)',
          color: 'var(--ml-color-text-primary, #2563EB)',
          border: 'rgba(37, 99, 235,0.25)',
        };
      default:
        return {
          bg: 'rgba(0,0,0,0.01)',
          color: 'var(--ml-color-text-muted, #bbb)',
          border: 'rgba(0,0,0,0.06)',
        };
    }
  })();

  const handleToggleTask = (taskId) => {
    onUpdatePhase(phase.id, {
      tasks: phase.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
    });
  };

  const handleEditTask = (taskId, newLabel) => {
    onUpdatePhase(phase.id, {
      tasks: phase.tasks.map((t) => (t.id === taskId ? { ...t, label: newLabel } : t)),
    });
  };

  const handleDeleteTask = (taskId) => {
    onUpdatePhase(phase.id, { tasks: phase.tasks.filter((t) => t.id !== taskId) });
  };

  const handleAddTask = (label) => {
    onUpdatePhase(phase.id, {
      tasks: [...phase.tasks, { id: `t-${Date.now()}`, label, completed: false, critical: false }],
    });
  };

  const handleSaveName = () => {
    if (nameValue.trim()) onUpdatePhase(phase.id, { name: nameValue.trim() });
    setIsEditingName(false);
  };

  useEffect(() => {
    if (isEditingName && nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.select();
    }
  }, [isEditingName]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      style={{
        ...neutralGlass(),
        border: `1.5px solid ${isExpanded ? colors.border : 'rgba(0,0,0,0.06)'}`,
        borderRadius: '18px',
        overflow: 'hidden',
        boxShadow: isExpanded
          ? `0 8px 30px rgba(0,0,0,0.06), 0 0 0 1px ${colors.border}`
          : '0 2px 8px rgba(0,0,0,0.02)',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    >
      {/* Header */}
      <PhaseCardHeader
        phase={phase}
        index={index}
        status={status}
        isExpanded={isExpanded}
        colors={colors}
        Icon={Icon}
        completedCount={completedCount}
        totalCount={totalCount}
        taskProgress={taskProgress}
        isEditingName={isEditingName}
        setIsEditingName={setIsEditingName}
        nameValue={nameValue}
        setNameValue={setNameValue}
        nameInputRef={nameInputRef}
        handleSaveName={handleSaveName}
        onToggleExpand={onToggleExpand}
      />

      {/* Expanded Content */}
      <AnimatePresence>
        {isExpanded && (
          <PhaseExpandedContent
            phase={phase}
            status={status}
            taskProgress={taskProgress}
            editingTaskId={editingTaskId}
            setEditingTaskId={setEditingTaskId}
            handleToggleTask={handleToggleTask}
            handleEditTask={handleEditTask}
            handleDeleteTask={handleDeleteTask}
            handleAddTask={handleAddTask}
            onUpdatePhase={onUpdatePhase}
          />
        )}
      </AnimatePresence>

      <style>{`
                .task-actions { opacity: 0.3 !important; }
                div:hover > .task-actions { opacity: 1 !important; }
            `}</style>
    </motion.div>
  );
};

export default PhaseCard;
