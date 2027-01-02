import { getCurrentUser as getAuthUser } from "@/app/lib/auth";
import { NextRequest } from "next/server";
import { db } from "@/src/prisma/db";

// ---------------------------------------------------------------------------
// GET — List user's saved notes (authenticated)
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action");

  if (action === "list") {
    return handleListNotes(request);
  }

  // Default: return empty list for backward compatibility
  return Response.json({ notes: [] }, { status: 200 });
}

// ---------------------------------------------------------------------------
// POST — Create or update a saved note (authenticated)
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action");

  if (action === "create") {
    return handleCreateNote(await request.json(), request);
  }

  if (action === "update") {
    return handleUpdateNote(await request.json(), request);
  }

  // Default: try to parse as create for backward compatibility
  return handleCreateNote(await request.json(), request);
}

// ---------------------------------------------------------------------------
// DELETE — Delete a user's saved note (authenticated)
// ---------------------------------------------------------------------------

export async function DELETE(request: NextRequest) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));

  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in." },
      { status: 401 }
    );
  }

  if (!Number.isSafeInteger(id) || id <= 0) {
    return Response.json(
      { error: "A valid note ID is required." },
      { status: 400 }
    );
  }

  try {
    const deletedNote = await db.orm.public.SavedNote
      .where({
        id,
        userId: authUser.id,
      })
      .delete();

    if (!deletedNote) {
      return Response.json(
        { error: "Note not found." },
        { status: 404 }
      );
    }

    console.log(`[note] Deleted for user ${authUser.id}:`, id);

    return Response.json(
      { message: "Note deleted successfully." },
      { status: 200 }
    );
  } catch (error) {
    console.error("[note] Delete error:", error);

    return Response.json(
      { error: "Failed to delete note." },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// Internal handlers
// ---------------------------------------------------------------------------
async function handleCreateNote(body: unknown, request: NextRequest) {
  const safeBody = body as {
    content?: string;
    sermonId?: number | null;
    customTitle?: string;
    tags?: string[];
    isPublic?: boolean;
  };
  const { content, sermonId, customTitle, tags, isPublic } = safeBody;

  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in to save notes." },
      { status: 401 }
    );
  }

  if (!content || typeof content !== "string") {
    return Response.json(
      { error: "Note content is required." },
      { status: 400 }
    );
  }

  try {
    const note = await db.orm.public.SavedNote.create({
      userId: authUser.id,
      sermonId: sermonId || null,
      content,
      customTitle: customTitle || undefined,
      tags: tags || [],
      isPublic: isPublic || false,
    });

    console.log(`[note] Created for user ${authUser.id}:`, note.id);

    return Response.json(
      { message: "Note saved successfully.", noteId: note.id },
      { status: 201 }
    );
  } catch (error) {
    console.error("[note] Database error:", error);
    return Response.json(
      { error: "Failed to save note." },
      { status: 500 }
    );
  }
}

async function handleUpdateNote(body: unknown, request: NextRequest) {
  const safeBody = body as {
    id?: number;
    content?: string;
    customTitle?: string;
    tags?: string[];
    isPinned?: boolean;
  };

  const { id, content, customTitle, tags, isPinned } = safeBody;

  const authUser = await getAuthUser(request);

  if (!authUser || !id) {
    return Response.json(
      { error: "You must be signed in and provide a note ID." },
      { status: 400 }
    );
  }

  try {
    const existing = await db.orm.public.SavedNote.first({
      id,
      userId: authUser.id,
    });

    if (!existing) {
      return Response.json(
        { error: "Note not found." },
        { status: 404 }
      );
    }

    const updateData: {
      content?: string;
      customTitle?: string | null;
      tags?: string[];
      isPinned?: boolean;
    } = {};

    if (content !== undefined) {
      updateData.content = content;
    }

    if (customTitle !== undefined) {
      updateData.customTitle = customTitle;
    }

    if (tags !== undefined) {
      updateData.tags = tags;
    }

    if (isPinned !== undefined) {
      updateData.isPinned = isPinned;
    }

    await db.orm.public.SavedNote
      .where({
        id,
        userId: authUser.id,
      })
      .update(updateData);

    return Response.json(
      { message: "Note updated successfully." },
      { status: 200 }
    );
  } catch (error) {
    console.error("[note] Database error:", error);

    return Response.json(
      { error: "Failed to update note." },
      { status: 500 }
    );
  }
}

async function handleListNotes(request: NextRequest) {
  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in." },
      { status: 401 }
    );
  }

  try {
    const notes = await db.orm.public.SavedNote
      .where({ userId: authUser.id })
      .orderBy((n) => n.createdAt.desc())
      .all();

    return Response.json(
      { notes: notes.map((n) => ({
        id: n.id,
        content: n.content,
        customTitle: n.customTitle,
        tags: n.tags,
        sermonId: n.sermonId,
        isPublic: n.isPublic,
        isPinned: n.isPinned,
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      }))},
      { status: 200 }
    );
  } catch (error) {
  console.error("[note] Database error:", error);

  return Response.json(
    { error: "Failed to retrieve saved notes." },
    { status: 500 }
  );
}
}
