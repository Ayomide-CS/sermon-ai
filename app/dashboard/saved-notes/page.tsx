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
      <div>
        <h1 style={{ fontSize: "clamp(1.6rem, 4vw, 2.25rem)", letterSpacing: "-0.045em", marginBottom: "0.5rem" }}>
          Saved Notes
        </h1>
        <p style={{ color: "var(--ink-muted)", marginBottom: "2rem" }}>Loading your notes...</p>
      </div>
    );
  }

  return (
    <div>
      <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "1rem",
        flexWrap: "wrap",
        marginBottom: "0.75rem",
      }}
    >
  <h1 style={{ margin: 0 }}>Saved Notes</h1>

  <button
    type="button"
    onClick={() => {
      setShowCreateForm(!showCreateForm);
      setError("");
    }}
    disabled={editingId !== null}
    style={{
      background: "var(--accent)",
      color: "#ffffff",
      border: "1px solid var(--accent)",
      padding: "0.7rem 1rem",
      borderRadius: "0.6rem",
      cursor: "pointer",
      fontSize: "0.85rem",
      fontWeight: 600,
    }}
  >
    {showCreateForm ? "Close Form" : "+ Create Note"}
  </button>
</div>

<div
  style={{
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "1rem",
    marginTop: "1.5rem",
    marginBottom: "2rem",
  }}
>
  {[
    { label: "Total Notes", value: totalNotes },
    { label: "Pinned Notes", value: pinnedNotes },
    { label: "Unpinned Notes", value: unpinnedNotes },
  ].map((stat) => (
    <div
      key={stat.label}
      style={{
        padding: "1.25rem",
        border: "1px solid var(--line)",
        borderRadius: "1rem",
        background: "var(--card)",
      }}
    >
      <p
        style={{
          margin: 0,
          color: "var(--muted)",
          fontSize: "0.85rem",
          fontWeight: 600,
        }}
      >
        {stat.label}
      </p>

      <h2
        style={{
          margin: "0.5rem 0 0",
          fontSize: "2rem",
          color: "var(--text)",
        }}
      >
        {stat.value}
      </h2>
    </div>
  ))}
</div>

      <p style={{ color: "var(--ink-muted)", marginBottom: "2rem" }}>Your personal reflections and study notes.</p>

  <div
  style={{
    display: "flex",
    gap: "0.75rem",
    margin: "1.25rem 0",
    flexWrap: "wrap",
    alignItems: "center",
  }}
>
  {/* Search */}
  <input
    type="search"
    value={searchQuery}
    onChange={(e) => setSearchQuery(e.target.value)}
    placeholder="Search notes by title, content or tags..."
    style={{
      flex: 1,
      minWidth: "220px",
      padding: "0.85rem 1rem",
      border: "1px solid var(--line)",
      borderRadius: "0.65rem",
      background: "var(--surface)",
      color: "var(--ink)",
      fontSize: "0.9rem",
      boxSizing: "border-box",
    }}
  />

  <div
  style={{
    display: "flex",
    gap: "0.5rem",
    flexWrap: "wrap",
    marginTop: "1rem",
    marginBottom: "1rem",
  }}
>
  <div
  style={{
    display: "flex",
    gap: "0.6rem",
    flexWrap: "wrap",
    marginTop: "1rem",
    marginBottom: "1.5rem",
  }}
>
  {[
    { label: "All Notes", value: "all" },
    { label: "📌 Pinned", value: "pinned" },
    { label: "Unpinned", value: "unpinned" },
  ].map((filter) => (
    <button
      key={filter.value}
      onClick={() =>
        setPinFilter(
          filter.value as "all" | "pinned" | "unpinned"
        )
      }
      style={{
        padding: "0.55rem 1rem",
        borderRadius: "999px",
        border: "1px solid var(--line)",
        background:
          pinFilter === filter.value
            ? "var(--accent)"
            : "transparent",
        color:
          pinFilter === filter.value
            ? "#ffffff"
            : "var(--text)",
        fontWeight: 600,
        fontSize: "0.85rem",
        cursor: "pointer",
        transition: "all 0.2s ease",
      }}
    >
      {filter.label}
    </button>
  ))}
</div>
</div>

  {/* Tag filter */}
  <select
    value={selectedTag}
    onChange={(e) => setSelectedTag(e.target.value)}
    style={{
      minWidth: "170px",
      padding: "0.85rem",
      border: "1px solid var(--line)",
      borderRadius: "0.65rem",
      background: "var(--surface)",
      color: "var(--ink)",
      fontSize: "0.9rem",
    }}
  >
    <option value="">All Tags</option>

    {availableTags.map((tag) => (
      <option key={tag} value={tag}>
        {tag}
      </option>
    ))}
  </select>

  {/* Clear filters */}
  {(searchQuery || selectedTag) && (
    <button
      type="button"
      onClick={() => {
        setSearchQuery("");
        setSelectedTag("");
      }}
      style={{
        padding: "0.85rem 1rem",
        border: "1px solid var(--line)",
        borderRadius: "0.65rem",
        background: "transparent",
        color: "var(--ink)",
        fontSize: "0.85rem",
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      Clear Filters
    </button>
  )}
</div>

      {showCreateForm && (
  <div
    style={{
      background: "var(--surface)",
      border: "1px solid var(--line)",
      borderRadius: "0.85rem",
      padding: "1.25rem",
      marginBottom: "1.5rem",
      display: "grid",
      gap: "1rem",
    }}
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
        type="text"
        value={newTitle}
        onChange={(e) => setNewTitle(e.target.value)}
        placeholder="e.g. Lessons on Faith"
        style={{
          width: "100%",
          padding: "0.75rem",
          border: "1px solid var(--line)",
          borderRadius: "0.5rem",
          marginTop: "0.4rem",
          boxSizing: "border-box",
        }}
      />
    </div>

    {/* Content */}
    <div>
      <label htmlFor="new-note-content">Note Content</label>
      <textarea
        id="new-note-content"
        value={newContent}
        onChange={(e) => setNewContent(e.target.value)}
        placeholder="Write your thoughts here..."
        rows={7}
        style={{
          width: "100%",
          padding: "0.75rem",
          border: "1px solid var(--line)",
          borderRadius: "0.5rem",
          marginTop: "0.4rem",
          boxSizing: "border-box",
          resize: "vertical",
          fontFamily: "inherit",
          lineHeight: 1.6,
        }}
      />
    </div>

    {/* Tags */}
    <div>
      <label htmlFor="new-note-tags">Tags (separate with commas)</label>
      <input
        id="new-note-tags"
        type="text"
        value={newTags}
        onChange={(e) => setNewTags(e.target.value)}
        placeholder="faith, prayer, obedience"
        style={{
          width: "100%",
          padding: "0.75rem",
          border: "1px solid var(--line)",
          borderRadius: "0.5rem",
          marginTop: "0.4rem",
          boxSizing: "border-box",
        }}
      />
    </div>

    {/* Actions */}
    <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
      <button
        type="button"
        onClick={handleCreateNote}
        disabled={creating}
        style={{
          background: "var(--accent)",
          color: "#ffffff",
          border: "1px solid var(--accent)",
          padding: "0.7rem 1.1rem",
          borderRadius: "0.5rem",
          cursor: creating ? "not-allowed" : "pointer",
          fontSize: "0.85rem",
          fontWeight: 600,
          opacity: creating ? 0.7 : 1,
        }}
      >
        {creating ? "Saving..." : "Save Note"}
      </button>

      <button
        type="button"
        onClick={() => {
          setShowCreateForm(false);
          setNewTitle("");
          setNewContent("");
          setNewTags("");
          setError("");
        }}
        disabled={creating}
        style={{
          background: "transparent",
          color: "var(--ink)",
          border: "1px solid var(--line)",
          padding: "0.7rem 1.1rem",
          borderRadius: "0.5rem",
          cursor: creating ? "not-allowed" : "pointer",
          fontSize: "0.85rem",
          fontWeight: 600,
        }}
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
  <div
    style={{
      textAlign: "center",
      padding: "3rem 1rem",
      border: "1px dashed var(--line)",
      borderRadius: "0.85rem",
    }}
  >
    <h3>No saved notes yet</h3>
    <p style={{ color: "var(--ink-muted)" }}>
      Start capturing your thoughts, reflections and study notes.
    </p>
    <button
      type="button"
      onClick={() => setShowCreateForm(true)}
    >
      + Create Your First Note
    </button>
  </div>
) : filteredNotes.length === 0 ? (
  <div
    style={{
      textAlign: "center",
      padding: "3rem 1rem",
      border: "1px dashed var(--line)",
      borderRadius: "0.85rem",
    }}
  >
    <h3>No matching notes found</h3>
    <p style={{ color: "var(--ink-muted)" }}>
      Try another search term or clear your search.
    </p>
    <button
      type="button"
      onClick={() => setSearchQuery("")}
    >
      Clear Search
    </button>
  </div>
) : (
  <div style={{ display: "grid", gap: "1rem" }}>
    {sortedNotes.map((note) => (
            <div
              key={note.id}
              style={{
                background: "var(--paper)",
                border: "1px solid var(--line)",
                borderRadius: "1.25rem",
                padding: "1.5rem",
                transition: "box-shadow 160ms ease",
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.boxShadow = "var(--shadow)"; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.boxShadow = "none"; }}
            >
              <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "1rem",
            flexWrap: "wrap",
            marginBottom: "1rem",
          }}
        >
          <div style={{ flex: 1, minWidth: "180px" }}>
            <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          flexWrap: "wrap",
        }}
            >
        <h3 style={{ margin: 0 }}>
          {note.customTitle || `Note #${note.id}`}
        </h3>

        {note.isPinned && (
          <span
            style={{
              fontSize: "0.7rem",
              fontWeight: 700,
              color: "var(--accent-dark)",
              background: "var(--accent)",
              padding: "0.25rem 0.6rem",
              borderRadius: "999px",
            }}
          >
            📌 PINNED
          </span>
        )}
      </div>

      {note.sermonId && (
      <Link
          href={`/sermons/${note.sermonId}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
            marginTop: "1rem",
            color: "var(--accent-dark)",
            fontSize: "0.85rem",
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          📖 View Original Sermon →
        </Link>
      )}
            {note.sermonId && (
              <Link
                href={`/sermons/${note.sermonId}`}
                style={{
                  display: "inline-block",
                  marginTop: "0.4rem",
                  fontSize: "0.8rem",
                }}
              >
                View Sermon
              </Link>
            )}
          </div>

          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {/* Edit button */}
            <button
              onClick={() => handleEditNote(note)}
              disabled={editingId !== null || deletingId === note.id}
              style={{
                border: "1px solid var(--line)",
                background: "transparent",
                color: "var(--accent-dark)",
                padding: "0.45rem 0.75rem",
                borderRadius: "0.5rem",
                cursor: "pointer",
                fontSize: "0.8rem",
                fontWeight: 600,
                }}
             >
              Edit
          </button>

    {/* Pin / Unpin button */}
      <button
          onClick={() => handleTogglePin(note)}
          disabled={editingId !== null || deletingId === note.id}
          style={{
            border: "1px solid var(--line)",
            background: note.isPinned ? "var(--accent)" : "transparent",
            color: note.isPinned ? "#ffffff" : "var(--accent-dark)",
            padding: "0.45rem 0.75rem",
            borderRadius: "0.5rem",
            cursor: "pointer",
            fontSize: "0.8rem",
            fontWeight: 600,
            opacity: editingId !== null || deletingId === note.id ? 0.6 : 1,
          }}
        >
          {note.isPinned ? "📌 Unpin" : "📌 Pin"}
      </button>

    {/* Delete button */}
    <button
      onClick={() => handleDeleteNote(note.id)}
      disabled={deletingId === note.id || editingId !== null}
      style={{
        border: "1px solid var(--line)",
        background: "transparent",
        color: "#dc2626",
        padding: "0.45rem 0.75rem",
        borderRadius: "0.5rem",
        cursor: "pointer",
        fontSize: "0.8rem",
        fontWeight: 600,
        opacity: deletingId === note.id ? 0.6 : 1,
      }}
    >
      {deletingId === note.id ? "Deleting..." : "Delete"}
    </button>
  </div>
</div>
              
      {editingId === note.id ? (
      <div style={{ display: "grid", gap: "0.9rem" }}>
        {/* Note title */}
        <div>
          <label htmlFor={`edit-title-${note.id}`}>
            Title
          </label>

      <input
        id={`edit-title-${note.id}`}
        type="text"
        value={editTitle}
        onChange={(e) => setEditTitle(e.target.value)}
        placeholder="Enter note title"
        style={{
          width: "100%",
          padding: "0.7rem",
          border: "1px solid var(--line)",
          borderRadius: "0.5rem",
          marginTop: "0.35rem",
        }}
      />
    </div>

        {/* Note content */}
          <div>
            <label htmlFor={`edit-content-${note.id}`}>
              Note Content
            </label>

            <textarea
              id={`edit-content-${note.id}`}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={7}
              style={{
                width: "100%",
                padding: "0.7rem",
                border: "1px solid var(--line)",
                borderRadius: "0.5rem",
                marginTop: "0.35rem",
                resize: "vertical",
                fontFamily: "inherit",
                lineHeight: 1.6,
              }}
            />
          </div>

          {/* Note tags */}
          <div>
            <label htmlFor={`edit-tags-${note.id}`}>
              Tags (separate with commas)
            </label>

            <input
              id={`edit-tags-${note.id}`}
              type="text"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="faith, prayer, obedience"
              style={{
                width: "100%",
                padding: "0.7rem",
                border: "1px solid var(--line)",
                borderRadius: "0.5rem",
                marginTop: "0.35rem",
              }}
            />
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: "0.75rem" }}>
            <button
            type="button"
            onClick={() => handleSaveNote(note.id)}
            disabled={savingId === note.id}
            style={{
              background: "var(--accent)",
              color: "#ffffff",
              border: "1px solid var(--accent)",
              padding: "0.65rem 1.1rem",
              borderRadius: "0.5rem",
              cursor: savingId === note.id ? "not-allowed" : "pointer",
              fontSize: "0.85rem",
              fontWeight: 600,
              opacity: savingId === note.id ? 0.7 : 1,
            }}
          >
            {savingId === note.id ? "Saving..." : "Save Changes"}
          </button>

            <button
            type="button"
            onClick={() => setEditingId(null)}
            disabled={savingId === note.id}
            style={{
              background: "transparent",
              color: "var(--ink)",
              border: "1px solid var(--line)",
              padding: "0.65rem 1.1rem",
              borderRadius: "0.5rem",
              cursor: savingId === note.id ? "not-allowed" : "pointer",
              fontSize: "0.85rem",
              fontWeight: 600,
              opacity: savingId === note.id ? 0.6 : 1,
            }}
          >
            Cancel
          </button>
          </div>
        </div>
      ) : (
        <>
          {/* Original note content */}
          <p
            style={{
              color: "var(--ink-muted)",
              fontSize: "0.9rem",
              lineHeight: 1.6,
              margin: "0 0 0.75rem",
              whiteSpace: "pre-wrap",
              maxHeight: expandedId === note.id ? "none" : "4.8em",
              overflow: "hidden",
              cursor: "pointer",
            }}
            onClick={() =>
              setExpandedId(expandedId === note.id ? null : note.id)
            }
          >
            {note.content}
            {note.content.length > 300 && expandedId !== note.id && "..."}
          </p>

          {/* Original tags */}
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            {note.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>

          {/* Original timestamp */}
          <p>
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
      </div>
      ))}
      </div>
      )}
    </div>
  );
}
