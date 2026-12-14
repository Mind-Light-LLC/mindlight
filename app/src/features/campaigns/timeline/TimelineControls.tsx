import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Plus, Edit3, Trash2 } from 'lucide-react';
import DatePicker from '@components/ui/DatePicker';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

/* ─── Inline Date Picker ─── */
export const InlineDateInput = ({ value, onChange, label }) => {
  return (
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
        {label}
      </label>
      <DatePicker value={value || ''} onChange={onChange} />
    </div>
  );
};

/* ─── Editable Task Item ─── */
export const EditableTask = ({
  task,
  onToggle,
  onEdit,
  onDelete,
  isEditing,
  onStartEdit,
  onCancelEdit,
}) => {
  const [editValue, setEditValue] = useState(task.label);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleSave = () => {
    if (editValue.trim()) {
      onEdit(task.id, editValue.trim());
    }
    onCancelEdit();
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.2 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.65rem 0.85rem',
        ...(task.completed ? accentGlass('#2563EB') : neutralGlass()),
        border: `1.5px solid ${task.completed ? 'rgba(34, 197, 94, 0.15)' : 'rgba(0,0,0,0.05)'}`,
        borderRadius: '12px',
        transition: 'all 0.2s ease',
        boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
      }}
    >
      {/* Checkbox */}
      <motion.div
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => onToggle(task.id)}
        style={{
          width: '22px',
          height: '22px',
          borderRadius: '7px',
          border: `2px solid ${task.completed ? 'var(--ml-color-status-success, #22c55e)' : 'var(--ml-color-text-primary, #ddd)'}`,
          ...(task.completed ? accentGlass('#2563EB') : neutralGlass()),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          flexShrink: 0,
        }}
      >
        <AnimatePresence>
          {task.completed && (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
              <Check size={14} color="#fff" strokeWidth={3} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Task Label / Edit */}
      {isEditing ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
          <input
            ref={inputRef}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave();
              if (e.key === 'Escape') onCancelEdit();
            }}
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              fontSize: '0.82rem',
              fontWeight: '600',
              color: '#333',
              background: 'transparent',
              fontFamily: 'inherit',
            }}
          />
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleSave}
            style={{
              background: 'rgba(34,197,94,0.1)',
              border: 'none',
              borderRadius: '6px',
              padding: '4px',
              cursor: 'pointer',
              display: 'flex',
            }}
          >
            <Check size={14} color="#22c55e" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={onCancelEdit}
            style={{
              background: 'rgba(239,68,68,0.1)',
              border: 'none',
              borderRadius: '6px',
              padding: '4px',
              cursor: 'pointer',
              display: 'flex',
            }}
          >
            <X size={14} color="#ef4444" />
          </motion.button>
        </div>
      ) : (
        <span
          onDoubleClick={() => onStartEdit(task.id)}
          style={{
            flex: 1,
            fontSize: '0.82rem',
            fontWeight: '600',
            color: task.completed ? '#22c55e' : '#333',
            textDecoration: task.completed ? 'line-through' : 'none',
            opacity: task.completed ? 0.6 : 1,
            cursor: 'text',
            lineHeight: '1.4',
          }}
          title="Double-click to edit"
        >
          {task.label}
        </span>
      )}

      {/* Actions */}
      {!isEditing && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            opacity: 0.3,
            transition: 'opacity 0.2s',
          }}
          className="task-actions"
        >
          {task.critical && !task.completed && (
            <span
              style={{
                fontSize: '0.55rem',
                fontWeight: '800',
                padding: '0.12rem 0.35rem',
                background: 'rgba(239, 68, 68, 0.08)',
                color: '#ef4444',
                borderRadius: '4px',
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
              }}
            >
              KEY
            </span>
          )}
          <motion.button
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onStartEdit(task.id)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex',
            }}
          >
            <Edit3 size={13} color="var(--ml-color-text-muted, #aaa)" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onDelete(task.id)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex',
            }}
          >
            <Trash2 size={13} color="var(--ml-color-text-primary, #ddd)" />
          </motion.button>
        </div>
      )}
    </motion.div>
  );
};

/* ─── Add Task Input ─── */
export const AddTaskInput = ({ onAdd }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (isAdding && inputRef.current) inputRef.current.focus();
  }, [isAdding]);

  const handleAdd = () => {
    if (newLabel.trim()) {
      onAdd(newLabel.trim());
      setNewLabel('');
      setIsAdding(false);
    }
  };

  if (!isAdding) {
    return (
      <motion.button
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        onClick={() => setIsAdding(true)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.6rem 1rem',
          background: 'transparent',
          border: '1.5px dashed rgba(0,0,0,0.1)',
          borderRadius: '12px',
          fontSize: '0.8rem',
          fontWeight: '600',
          color: 'var(--ml-color-text-muted, #aaa)',
          cursor: 'pointer',
          width: '100%',
          transition: 'all 0.2s ease',
        }}
      >
        <Plus size={14} /> Add action item
      </motion.button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.55rem 0.85rem',
        ...neutralGlass(),
        border: '1.5px solid rgba(37, 99, 235,0.3)',
        borderRadius: '12px',
        boxShadow: '0 0 0 3px rgba(37, 99, 235,0.06)',
      }}
    >
      <Plus size={14} color="#2563EB" />
      <input
        ref={inputRef}
        value={newLabel}
        onChange={(e) => setNewLabel(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleAdd();
          if (e.key === 'Escape') {
            setIsAdding(false);
            setNewLabel('');
          }
        }}
        placeholder="What needs to happen?"
        style={{
          flex: 1,
          border: 'none',
          outline: 'none',
          fontSize: '0.82rem',
          fontWeight: '600',
          color: '#333',
          background: 'transparent',
          fontFamily: 'inherit',
        }}
      />
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={handleAdd}
        style={{
          ...accentGlass('#2563EB'),
          border: 'none',
          borderRadius: '7px',
          padding: '4px 10px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '0.7rem',
          fontWeight: '700',
          color: '#fff',
        }}
      >
        <Check size={12} /> Add
      </motion.button>
      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => {
          setIsAdding(false);
          setNewLabel('');
        }}
        style={{
          background: 'rgba(0,0,0,0.04)',
          border: 'none',
          borderRadius: '7px',
          padding: '4px 6px',
          cursor: 'pointer',
          display: 'flex',
        }}
      >
        <X size={14} color="#999" />
      </motion.button>
    </motion.div>
  );
};
