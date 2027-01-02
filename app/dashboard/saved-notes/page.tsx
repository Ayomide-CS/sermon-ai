"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";

interface NoteEntry {
  id: number;
  content: string;
  customTitle?: string | null;
  tags: string[];
  sermonId?: number | null;
  isPublic: boolean;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function SavedNotes() {
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editTags, setEditTags] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newTags, setNewTags] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [pinFilter, setPinFilter] = useState<"all" | "pinned" | "unpinned">("all");

  const availableTags = Array.from(
  new Set(notes.flatMap((note) => note.tags))
  ).sort((a, b) => a.localeCompare(b));

  const fetchNotes = useCallback(async () => {
    try {
      const accessToken = typeof window !== "undefined" ? localStorage.getItem("sermon_ai_access_token") : null;

      const headers: Record<string, string> = {};
      if (accessToken) {
        headers["Authorization"] = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/notes?action=list", { headers });

      if (!res.ok) {
        throw new Error("Failed to load notes");
      }

      const data = await res.json();
      setNotes(data.notes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);


  const handleDeleteNote = async (noteId: number) => {
  const confirmed = window.confirm(
    "Are you sure you want to delete this note? This action cannot be undone."
  );

  if (!confirmed) return;

  try {
    setDeletingId(noteId);
    setError("");

    const accessToken = localStorage.getItem("sermon_ai_access_token");

    const res = await fetch(`/api/notes?id=${noteId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Failed to delete note.");
    }

    setNotes((prevNotes) =>
      prevNotes.filter((note) => note.id !== noteId)
    );
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Failed to delete note."
    );
  } finally {
    setDeletingId(null);
  }
};

    const handleEditNote = (note: NoteEntry) => {
      setEditingId(note.id);
      setEditTitle(note.customTitle || "");
      setEditContent(note.content);
      setEditTags(note.tags.join(", "));
      setError("");
    };

    const handleSaveNote = async (noteId: number) => {
      if (!editContent.trim()) {
        setError("Note content cannot be empty.");
        return;
      }

    try {
      setSavingId(noteId);
      setError("");

    const accessToken = localStorage.getItem("sermon_ai_access_token");

    const res = await fetch("/api/notes?action=update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        id: noteId,
        customTitle: editTitle.trim() || null,
        content: editContent,
        tags: editTags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Failed to update note.");
    }

    setNotes((prevNotes) =>
      prevNotes.map((note) =>
        note.id === noteId
          ? {
              ...note,
              customTitle: editTitle.trim() || null,
              content: editContent,
              tags: editTags
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean),
              updatedAt: new Date().toISOString(),
            }
          : note
      )
    );

    setEditingId(null);
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Failed to update note."
    );
  } finally {
    setSavingId(null);
  }
};

const handleTogglePin = async (note: NoteEntry) => {
  try {
    setError("");

    const accessToken = localStorage.getItem("sermon_ai_access_token");

    const res = await fetch("/api/notes?action=update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        id: note.id,
        isPinned: !note.isPinned,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Failed to update pin status.");
    }

    setNotes((prevNotes) =>
      prevNotes.map((item) =>
        item.id === note.id
          ? {
              ...item,
              isPinned: !note.isPinned,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Failed to update pin status."
    );
  }
};

const filteredNotes = notes.filter((note) => {
  const query = searchQuery.toLowerCase().trim();

  const matchesSearch =
    !query ||
    note.customTitle?.toLowerCase().includes(query) ||
    note.content.toLowerCase().includes(query) ||
    note.tags.some((tag) =>
      tag.toLowerCase().includes(query)
    );

  const matchesTag =
    !selectedTag ||
    note.tags.some(
      (tag) => tag.toLowerCase() === selectedTag.toLowerCase()
    );

  const matchesPin =
    pinFilter === "all" ||
    (pinFilter === "pinned" && note.isPinned) ||
    (pinFilter === "unpinned" && !note.isPinned);

  return matchesSearch && matchesTag && matchesPin;
});

const sortedNotes = [...filteredNotes].sort((a, b) => {
  if (a.isPinned !== b.isPinned) {
    return Number(b.isPinned) - Number(a.isPinned);
  }

  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
});

const totalNotes = notes.length;

const pinnedNotes = notes.filter(
  (note) => note.isPinned
).length;

const unpinnedNotes = totalNotes - pinnedNotes;

const handleCreateNote = async () => {
  if (!newContent.trim()) {
    setError("Note content cannot be empty.");
    return;
  }

  try {
    setCreating(true);
    setError("");

    const accessToken = localStorage.getItem("sermon_ai_access_token");

    const res = await fetch("/api/notes?action=create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        customTitle: newTitle.trim() || undefined,
        content: newContent.trim(),
        tags: newTags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        sermonId: null,
        isPublic: false,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || "Failed to create note.");
    }

    // Clear the form
    setNewTitle("");
    setNewContent("");
    setNewTags("");
    setShowCreateForm(false);

    // Reload notes so the newly created note appears
    await fetchNotes();

  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Failed to create note."
    );
  } finally {
    setCreating(false);
  }
};

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchNotes();
  }, [fetchNotes]);

  if (loading) {
    return (
      <div className="notes-layout">
        <h1 style={{ fontSize: "clamp(1.6rem, 4vw, 2.25rem)", letterSpacing: "-0.045em", marginBottom: "0.5rem" }}>
          Saved Notes
        </h1>
        <p style={{ color: "var(--ink-muted)", marginBottom: "2rem" }}>Loading your notes...</p>
      </div>
    );
  }

  return (
    <div className="notes-layout">
      <div
        className="notes-heading"
      >
  <h1>Saved Notes</h1>

  <button
    type="button"
    onClick={() => {
      setShowCreateForm(!showCreateForm);
      setError("");
    }}
    disabled={editingId !== null}
    className="btn btn--accent"
  >
    {showCreateForm ? "Close Form" : "+ Create Note"}
  </button>
</div>

<div
  className="notes-stat-grid"
>
  {[
    { label: "Total Notes", value: totalNotes },
    { label: "Pinned Notes", value: pinnedNotes },
    { label: "Unpinned Notes", value: unpinnedNotes },
  ].map((stat) => (
    <div
      key={stat.label}
      className="notes-stat-card"
    >
      <p className="notes-stat-label">
        {stat.label}
      </p>

      <h2 className="notes-stat-value">
        {stat.value}
      </h2>
    </div>
  ))}
</div>

      <p className="notes-description">Your personal reflections and study notes.</p>

  <div className="notes-toolbar">
    <input
      className="notes-input notes-search"
      type="search"
      value={searchQuery}
      onChange={(e) => setSearchQuery(e.target.value)}
      placeholder="Search notes by title, content or tags..."
    />

    <select
      className="notes-input notes-select"
      value={selectedTag}
      onChange={(e) => setSelectedTag(e.target.value)}
    >
      <option value="">All Tags</option>
      {availableTags.map((tag) => (
        <option key={tag} value={tag}>
          {tag}
        </option>
      ))}
    </select>

  </div>

  <div className="notes-filter-list">
    {[
      { label: "All Notes", value: "all" },
      { label: "📌 Pinned", value: "pinned" },
      { label: "Unpinned", value: "unpinned" },
    ].map((filter) => (
      <button
        key={filter.value}
        type="button"
        className="notes-filter-button"
        aria-pressed={pinFilter === filter.value}
        onClick={() =>
          setPinFilter(
            filter.value as "all" | "pinned" | "unpinned"
          )
        }
      >
        {filter.label}
      </button>
    ))}
    {(searchQuery || selectedTag || pinFilter !== "all") && (
      <button
        type="button"
        className="notes-filter-button"
        onClick={() => {
          setSearchQuery("");
          setSelectedTag("");
          setPinFilter("all");
        }}
      >
        Clear Filters
      </button>
    )}
  </div>

      {showCreateForm && (
  <div
    className="note-form-panel"
  >
    <div>
      <h3 style={{ margin: "0 0 0.35rem" }}>Create a New Note</h3>
      <p style={{ margin: 0, color: "var(--ink-muted)", fontSize: "0.85rem" }}>
        Capture your thoughts, reflections and study notes.
      </p>
    </div>

    {/* Title */}
    <div>
      <label htmlFor="new-note-title">Title (optional)</label>
      <input
        id="new-note-title"
        className="note-form-control"
        type="text"
        value={newTitle}
        onChange={(e) => setNewTitle(e.target.value)}
        placeholder="e.g. Lessons on Faith"
      />
    </div>

    {/* Content */}
    <div>
      <label htmlFor="new-note-content">Note Content</label>
      <textarea
        id="new-note-content"
        className="note-form-control note-form-control--textarea"
        value={newContent}
        onChange={(e) => setNewContent(e.target.value)}
        placeholder="Write your thoughts here..."
        rows={7}
      />
    </div>

    {/* Tags */}
    <div>
      <label htmlFor="new-note-tags">Tags (separate with commas)</label>
      <input
        id="new-note-tags"
        className="note-form-control"
        type="text"
        value={newTags}
        onChange={(e) => setNewTags(e.target.value)}
        placeholder="faith, prayer, obedience"
      />
    </div>

    {/* Actions */}
    <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
      <button
        type="button"
        className="btn btn--accent"
        onClick={handleCreateNote}
        disabled={creating}
      >
        {creating ? "Saving..." : "Save Note"}
      </button>

      <button
        type="button"
        className="btn btn--ghost"
        onClick={() => {
          setShowCreateForm(false);
          setNewTitle("");
          setNewContent("");
          setNewTags("");
          setError("");
        }}
        disabled={creating}
      >
        Cancel
      </button>
    </div>
  </div>
)}

      {error && (
        <p className="error-message">{error}</p>
      )}

      {notes.length === 0 ? (
  <div className="notes-empty">
    <h3>No saved notes yet</h3>
    <p style={{ color: "var(--ink-muted)" }}>
      Start capturing your thoughts, reflections and study notes.
    </p>
    <button
      type="button"
      className="btn btn--accent"
      onClick={() => setShowCreateForm(true)}
    >
      + Create Your First Note
    </button>
  </div>
) : filteredNotes.length === 0 ? (
  <div className="notes-empty">
    <h3>No matching notes found</h3>
    <p style={{ color: "var(--ink-muted)" }}>
      Try another search term or clear your search.
    </p>
    <button
      type="button"
      className="btn btn--ghost"
      onClick={() => setSearchQuery("")}
    >
      Clear Search
    </button>
  </div>
) : (
  <div className="note-list">
    {sortedNotes.map((note) => (
      <article key={note.id} className="note-card">
        <div className="note-card__header">
          <div style={{ flex: 1, minWidth: "180px" }}>
            <div className="note-card__identity">
              <h3 className="note-card__title">
                {note.customTitle || `Note #${note.id}`}
              </h3>
              {note.isPinned && (
                <span className="note-card__pin-badge">📌 PINNED</span>
              )}
            </div>
            {note.sermonId && (
              <Link
                href={`/sermons/${note.sermonId}`}
                className="note-card__sermon-link"
              >
                📖 View Original Sermon →
              </Link>
            )}
          </div>

          <div className="note-card__actions">
            <button
              type="button"
              className="note-card__action"
              onClick={() => handleEditNote(note)}
              disabled={editingId !== null || deletingId === note.id}
            >
              Edit
            </button>

            <button
          type="button"
          className={`note-card__action${note.isPinned ? " note-card__action--pinned" : ""}`}
          onClick={() => handleTogglePin(note)}
          disabled={editingId !== null || deletingId === note.id}
            >
              {note.isPinned ? "📌 Unpin" : "📌 Pin"}
            </button>

            <button
          type="button"
          className="note-card__action note-card__action--danger"
          onClick={() => handleDeleteNote(note.id)}
          disabled={deletingId === note.id || editingId !== null}
            >
              {deletingId === note.id ? "Deleting..." : "Delete"}
            </button>
          </div>
        </div>
              
      {editingId === note.id ? (
      <div className="note-edit-form">
        {/* Note title */}
        <div>
          <label htmlFor={`edit-title-${note.id}`}>
            Title
          </label>

      <input
        id={`edit-title-${note.id}`}
        className="note-form-control"
        type="text"
        value={editTitle}
        onChange={(e) => setEditTitle(e.target.value)}
        placeholder="Enter note title"
      />
    </div>

        {/* Note content */}
          <div>
            <label htmlFor={`edit-content-${note.id}`}>
              Note Content
            </label>

            <textarea
              id={`edit-content-${note.id}`}
              className="note-form-control note-form-control--textarea"
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={7}
            />
          </div>

          {/* Note tags */}
          <div>
            <label htmlFor={`edit-tags-${note.id}`}>
              Tags (separate with commas)
            </label>

            <input
              id={`edit-tags-${note.id}`}
              className="note-form-control"
              type="text"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="faith, prayer, obedience"
            />
          </div>

          {/* Action buttons */}
          <div className="note-card__actions">
            <button
            type="button"
            className="btn btn--accent"
            onClick={() => handleSaveNote(note.id)}
            disabled={savingId === note.id}
          >
            {savingId === note.id ? "Saving..." : "Save Changes"}
          </button>

            <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setEditingId(null)}
            disabled={savingId === note.id}
          >
            Cancel
          </button>
          </div>
        </div>
      ) : (
        <>
          {/* Original note content */}
          <p
            className="note-card__content note-card__content--expandable"
            style={{
              maxHeight: expandedId === note.id ? "none" : "4.8em",
            }}
            onClick={() =>
              setExpandedId(expandedId === note.id ? null : note.id)
            }
          >
            {note.content}
            {note.content.length > 300 && expandedId !== note.id && "..."}
          </p>

          {/* Original tags */}
          <div className="note-card__tags">
            {note.tags.map((tag) => (
              <span key={tag} className="note-card__tag">{tag}</span>
            ))}
          </div>

          {/* Original timestamp */}
          <p className="note-card__timestamp">
            Updated {new Date(note.updatedAt).toLocaleDateString()} at{" "}
            {new Date(note.updatedAt).toLocaleTimeString()}
            {note.content.length > 300 && (
              <span>
                {expandedId === note.id ? "[show less]" : "[read more]"}
              </span>
            )}
          </p>
        </>
      )}
      </article>
      ))}
      </div>
      )}
    </div>
  );
}
