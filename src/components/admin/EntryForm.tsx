import { useState, FormEvent } from 'react';
import { KB_CATEGORIES } from '../../hooks';
import type { KbEntry, KbCategory } from '../../hooks';

export interface EntryFormProps {
  initial?: KbEntry;
  onSave: (data: Omit<KbEntry, '_id' | '_createdAt' | '_updatedAt'>) => Promise<void>;
  onCancel: () => void;
}

function EntryForm({ initial, onSave, onCancel }: EntryFormProps) {
  const [title, setTitle] = useState(initial?.title || '');
  const [category, setCategory] = useState<KbCategory>((initial?.category as KbCategory) || 'biography');
  const [content, setContent] = useState(initial?.content || '');
  const [date, setDate] = useState(initial?.date || '');
  const [sortOrder, setSortOrder] = useState<number | ''>(initial?.sortOrder ?? '');
  const [isActive, setIsActive] = useState(initial?.isActive !== false);
  const [isSaving, setIsSaving] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave({
        title,
        category,
        content,
        date: date || undefined,
        sortOrder: sortOrder !== '' ? sortOrder : undefined,
        isActive,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 bg-surface/50 border border-ink/10 rounded-lg space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-xs font-medium text-accent mb-2 uppercase tracking-widest">Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full px-4 py-3 bg-ink/5 border border-ink/10 text-ink rounded-sm focus:outline-hidden focus:border-accent transition-colors"
            placeholder="Entry title"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-accent mb-2 uppercase tracking-widest">Category *</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as KbCategory)}
            className="w-full px-4 py-3 bg-ink/5 border border-ink/10 text-ink rounded-sm focus:outline-hidden focus:border-accent transition-colors"
          >
            {KB_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value} className="bg-surface">
                {cat.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-accent mb-2 uppercase tracking-widest">Content *</label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          rows={8}
          className="w-full px-4 py-3 bg-ink/5 border border-ink/10 text-ink rounded-sm focus:outline-hidden focus:border-accent transition-colors resize-y"
          placeholder="Entry content (plain text)"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-xs font-medium text-muted mb-2 uppercase tracking-widest">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-4 py-3 bg-ink/5 border border-ink/10 text-ink rounded-sm focus:outline-hidden focus:border-accent transition-colors"
          />
        </div>

        <div className="flex items-end pb-1">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-5 h-5 rounded-sm border-ink/20 bg-ink/5 text-accent focus:ring-accent"
            />
            <span className="text-muted text-sm">Active</span>
          </label>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowAdvanced(!showAdvanced)}
        className="text-muted text-xs uppercase tracking-wider hover:text-muted transition-colors"
      >
        {showAdvanced ? 'Hide' : 'Show'} Advanced
      </button>

      {showAdvanced && (
        <div>
          <label className="block text-xs font-medium text-muted mb-2 uppercase tracking-widest">Sort Order</label>
          <input
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value ? parseInt(e.target.value, 10) : '')}
            className="w-full max-w-xs px-4 py-3 bg-ink/5 border border-ink/10 text-ink rounded-sm focus:outline-hidden focus:border-accent transition-colors"
            placeholder="Optional numeric order"
          />
        </div>
      )}

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={isSaving}
          className={`px-8 py-3 font-medium uppercase tracking-wider text-sm transition-all duration-300 ${
            isSaving ? 'bg-edge/50 text-muted cursor-not-allowed' : 'bg-accent text-canvas hover:bg-ink'
          }`}
        >
          {isSaving ? 'Saving...' : initial ? 'Update' : 'Create'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-8 py-3 text-muted border border-ink/10 uppercase tracking-wider text-sm hover:border-ink/30 transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default EntryForm;
