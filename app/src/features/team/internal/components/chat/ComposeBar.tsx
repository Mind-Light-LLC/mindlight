import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Paperclip, Smile, Send, Loader2, X, FileText } from 'lucide-react';
import { useSignedAssetUrl } from '@hooks/useSignedAssetUrl';
import { useSlashSkillPicker } from '../../../hooks/useSlashSkillPicker';
import FileSelectionModal from './FileSelectionModal';
import MentionPopover, { MENTION_AGENTS } from './MentionPopover';
import SlashSkillPopover from './SlashSkillPopover';

const firstNameOf = (name) => name.trim().split(/\s+/)[0] || name;

// ═══════════════════════════════════════════════════════════════════════════════
// ComposeBar — message input + send button
// ═══════════════════════════════════════════════════════════════════════════════
const ComposeBar = ({
  messageText,
  setMessageText,
  onSend,
  sending,
  channelName,
  isDm,
  nonprofit,
  onTyping,
  teamMembers = [],
  onRunSkill,
}) => {
  const [showFileModal, setShowFileModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  // Private bucket: preview through a signed URL, not the stored public form.
  const selectedFilePreviewUrl = useSignedAssetUrl(selectedFile?.url);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionFilter, setMentionFilter] = useState('');
  // Teammates picked from the popover this draft; resolved to profile ids on send.
  const [pendingMentions, setPendingMentions] = useState([]);
  // "/" skill picker; picking a skill clears the draft and runs it via the runner.
  const slashPicker = useSlashSkillPicker({
    onRun: (skill) => {
      setMessageText('');
      onRunSkill?.(skill);
    },
  });

  const handleKeyDown = (e) => {
    if (slashPicker.handleKeyDown(e)) return;
    if (showMentions) {
      if (e.key === 'Escape') {
        setShowMentions(false);
        return;
      }
      // Basic keyboard nav could be added here
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (showMentions) {
        // Just close it if enter is pressed during mention
        setShowMentions(false);
      } else {
        handleSend();
      }
    }
  };

  const handleTextChange = (e) => {
    const val = e.target.value;
    setMessageText(val);
    slashPicker.handleTextChange(val);

    if (val.trim()) onTyping?.();

    // Look for @mentions
    const lastWordRegex = /(?:\s|^)@(\w*)$/;
    const match = val.match(lastWordRegex);

    if (match) {
      setShowMentions(true);
      setMentionFilter(match[1].toLowerCase());
    } else {
      setShowMentions(false);
    }
  };

  const insertToken = (token) => {
    const lastWordRegex = /(?:\s|^)@(\w*)$/;
    setMessageText(messageText.replace(lastWordRegex, ` @${token} `));
    setShowMentions(false);
  };

  const insertAgentMention = (agentId) => insertToken(agentId);

  const insertMemberMention = (member) => {
    insertToken(firstNameOf(member.name));
    setPendingMentions((prev) =>
      prev.some((m) => m.profileId === member.profileId) ? prev : [...prev, member],
    );
  };

  const handleSend = () => {
    if ((!messageText.trim() && !selectedFile) || sending) return;

    const fileMetadata = selectedFile
      ? {
          name: selectedFile.name,
          url: selectedFile.url,
          type: selectedFile.type,
          size: selectedFile.size,
          source: selectedFile.source,
        }
      : null;

    // Keep only mentions whose @handle still survives in the final text.
    const lower = messageText.toLowerCase();
    const mentions = pendingMentions
      .filter((m) => lower.includes(`@${firstNameOf(m.name).toLowerCase()}`))
      .map((m) => m.profileId);

    onSend(messageText, fileMetadata, Array.from(new Set(mentions)));
    setMessageText('');
    // The draft is gone; make sure the "/" picker is not left open on stale text.
    slashPicker.handleTextChange('');
    setSelectedFile(null);
    setPendingMentions([]);
  };

  const isImage = (type) => type?.startsWith('image/');

  return (
    <div
      style={{
        padding: '0.75rem 1.5rem 1rem',
        borderTop: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
        flexShrink: 0,
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: '0 0 12px 12px',
      }}
    >
      {/* File Preview */}
      <AnimatePresence>
        {selectedFile && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            style={{
              padding: '0.5rem',
              marginBottom: '0.5rem',
              background: 'var(--ml-color-bg-surface, var(--ml-glass-surface-bg))',
              borderRadius: '12px',
              border: '1px solid rgba(212, 175, 55, 0.2)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.75rem',
              maxWidth: '300px',
              position: 'relative',
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '8px',
                background: 'rgba(212, 175, 55, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              {isImage(selectedFile.type) ? (
                <img
                  src={selectedFilePreviewUrl || selectedFile.url}
                  alt="Preview"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <FileText size={20} color="var(--ml-color-accent-gold)" />
              )}
            </div>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <div
                style={{
                  fontSize: '0.75rem',
                  fontWeight: '800',
                  color: 'var(--ml-color-text-primary, var(--ml-media-overlay-dark))',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {selectedFile.name}
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--ml-color-text-muted, #999)' }}>
                Ready to send
              </div>
            </div>
            <button
              onClick={() => setSelectedFile(null)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--ml-color-text-muted, #999)',
                padding: '0.25rem',
              }}
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div style={{ position: 'relative' }}>
        {/* @mention picker — teammates + AI agents */}
        <AnimatePresence>
          {showMentions && (
            <MentionPopover
              filter={mentionFilter}
              agents={MENTION_AGENTS}
              members={teamMembers}
              onPickAgent={insertAgentMention}
              onPickMember={insertMemberMention}
            />
          )}
        </AnimatePresence>

        {/* "/" skill picker — run a workspace skill from chat */}
        <AnimatePresence>
          {slashPicker.isOpen && (
            <SlashSkillPopover
              skills={slashPicker.skills}
              activeIndex={slashPicker.activeIndex}
              onSelect={slashPicker.select}
              onHoverIndex={slashPicker.setActiveIndex}
            />
          )}
        </AnimatePresence>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.6rem 1rem',
            background: 'var(--ml-color-bg-surface, var(--ml-glass-surface-bg))',
            borderRadius: '12px',
            border: '1px solid var(--ml-color-border-subtle, rgba(0,0,0,0.06))',
          }}
        >
          <button
            onClick={() => setShowFileModal(true)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--ml-color-text-muted, #999)',
              padding: '0.25rem',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--ml-color-accent-gold)')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#999')}
          >
            <Paperclip size={18} />
          </button>
          <input
            value={messageText}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            placeholder={
              isDm
                ? `Message ${channelName || 'teammate'}…`
                : `Message ${channelName || 'Team Chat'}… ("/" for skills)`
            }
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              outline: 'none',
              fontSize: '0.9rem',
              color: 'var(--ml-color-text-primary)',
              fontFamily: '"Manrope", sans-serif',
            }}
          />
          <button
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--ml-color-text-muted, #999)',
            }}
          >
            <Smile size={18} />
          </button>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleSend}
            disabled={sending || (!messageText.trim() && !selectedFile)}
            style={{
              background:
                messageText.trim() || selectedFile
                  ? 'var(--ml-color-accent-gold)'
                  : 'rgba(0,0,0,0.06)',
              border: 'none',
              borderRadius: '10px',
              padding: '0.6rem 1.2rem',
              cursor: messageText.trim() || selectedFile ? 'pointer' : 'default',
              color: messageText.trim() || selectedFile ? '#fff' : '#ccc',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              fontWeight: '700',
              fontSize: '0.85rem',
            }}
          >
            {sending ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
              >
                <Loader2 size={16} />
              </motion.div>
            ) : (
              <>
                Send
                <Send size={14} />
              </>
            )}
          </motion.button>
        </div>
      </div>

      <FileSelectionModal
        isOpen={showFileModal}
        onClose={() => setShowFileModal(false)}
        nonprofitId={nonprofit?.id}
        onSelect={(file) => setSelectedFile(file)}
      />
    </div>
  );
};

export default ComposeBar;
