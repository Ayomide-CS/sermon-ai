import { getYouTubeVideoId, getYouTubeVideoMetadata } from "@/app/lib/youtube";
import { getYouTubeTranscript } from "@/app/lib/transcript";
import { getWhisperTranscript } from "@/app/lib/whisper";
import { getCurrentUser as getAuthUser } from "@/app/lib/auth";
import type { NextRequest } from "next/server";
import { db } from "@/src/prisma/db";

// ---------------------------------------------------------------------------
// Timeout helper
// ---------------------------------------------------------------------------

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  let timer: NodeJS.Timeout;

  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`[timeout] ${label} exceeded ${ms}ms`)),
        ms
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

// ---------------------------------------------------------------------------
// Timeout helper for database queries
// ---------------------------------------------------------------------------

async function withTimeoutQuery<T>(
  fn: () => T,
  ms: number,
  label: string
): Promise<T> {
  let timer: NodeJS.Timeout;

  return Promise.race([
    fn(),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`[timeout] ${label} exceeded ${ms}ms`)),
        ms
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

// ---------------------------------------------------------------------------
// POST — Process sermon or save sermon
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const saveParam = url.searchParams.get("save");

  // Save sermon
  if (saveParam === "1") {
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    return handleSaveSermon(body, request);
  }

  // -------------------------------------------------------------------------
  // Process YouTube sermon
  // -------------------------------------------------------------------------

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("youtubeUrl" in body) ||
    typeof body.youtubeUrl !== "string"
  ) {
    return Response.json(
      { error: "YouTube URL is required." },
      { status: 400 }
    );
  }

  const youtubeUrl = body.youtubeUrl.trim();

  const preferredMode =
    "mode" in body && typeof body.mode === "string"
      ? body.mode
      : undefined;

  if (!youtubeUrl) {
    return Response.json(
      { error: "YouTube URL is required." },
      { status: 400 }
    );
  }

  // Extract video ID
  const videoId = getYouTubeVideoId(youtubeUrl);

  if (!videoId) {
    return Response.json(
      { error: "Invalid YouTube URL." },
      { status: 400 }
    );
  }

  // -------------------------------------------------------------------------
  // Fetch YouTube metadata
  // -------------------------------------------------------------------------

  let metadata;

  try {
    metadata = await withTimeout(
      getYouTubeVideoMetadata(videoId),
      180_000,
      "youtube metadata"
    );
  } catch (error) {
    console.error("[sermon] Metadata error:", error);

    if (error instanceof Error && error.message.includes("timeout")) {
      return Response.json(
        { error: "Connection timed out while fetching video information." },
        { status: 504 }
      );
    }

    return Response.json(
      { error: "Unable to fetch YouTube video metadata." },
      { status: 502 }
    );
  }

  if (!metadata) {
    return Response.json(
      { error: "YouTube video not found." },
      { status: 404 }
    );
  }

  // -------------------------------------------------------------------------
  // Retrieve transcript
  // -------------------------------------------------------------------------

  let transcriptResult;
  let whisperUsed = false;

  try {
    if (preferredMode === "whisper") {
      console.log("[sermon] Using local Whisper transcription.");

      const whisperResult = await withTimeout(
        getWhisperTranscript(videoId),
        600_000,
        "whisper transcription"
      );

      if (whisperResult.status === "AVAILABLE") {
        transcriptResult = whisperResult;
        whisperUsed = true;
      } else {
        console.log("[sermon] Whisper unavailable. Trying YouTube transcript.");

        transcriptResult = await withTimeout(
          getYouTubeTranscript(videoId),
          180_000,
          "youtube transcript fallback"
        );
      }
    } else {
      // Default: YouTube transcript first
      transcriptResult = await withTimeout(
        getYouTubeTranscript(videoId),
        180_000,
        "youtube transcript"
      );

      if (transcriptResult.status === "NOT_AVAILABLE" ||
          transcriptResult.status === "DISABLED") {

        console.log(
          `[sermon] ${transcriptResult.status}. Trying local Whisper.`,
          { videoId }
        );

        const whisperResult = await withTimeout(
          getWhisperTranscript(videoId),
          600_000,
          "fallback whisper transcription"
        );

        if (whisperResult.status === "AVAILABLE") {
          transcriptResult = whisperResult;
          whisperUsed = true;
        } else if (whisperResult.status === "ERROR") {
          return Response.json(
            {
              error: "YouTube transcript unavailable and local transcription failed.",
              code: "TRANSCRIPTION_FAILED",
            },
            { status: 502 }
          );
        } else {
          return Response.json(
            {
              error: "No transcript is available for this sermon.",
              code: "TRANSCRIPT_NOT_AVAILABLE",
            },
            { status: 422 }
          );
        }
      }
    }
  } catch (error) {
    console.error("[sermon] Transcript retrieval error:", error);

    if (error instanceof Error && error.message.includes("timeout")) {
      return Response.json(
        {
          error: "Transcript retrieval timed out. Please try again.",
          code: "TRANSCRIPT_TIMEOUT",
        },
        { status: 504 }
      );
    }

    return Response.json(
      {
        error: "Something went wrong while retrieving the transcript.",
        code: "TRANSCRIPT_ERROR",
      },
      { status: 502 }
    );
  }

  // Handle unavailable video
  if (transcriptResult.status === "VIDEO_UNAVAILABLE") {
    return Response.json(
      {
        error: "This YouTube video is unavailable.",
        code: "VIDEO_UNAVAILABLE",
      },
      { status: 404 }
    );
  }

  if (transcriptResult.status === "ERROR") {
    return Response.json(
      {
        error: "Something went wrong while retrieving the transcript.",
        code: "TRANSCRIPT_ERROR",
      },
      { status: 502 }
    );
  }

  if (transcriptResult.status !== "AVAILABLE") {
    return Response.json(
      {
        error: "Could not obtain a transcript for this sermon.",
        code: "TRANSCRIPT_NOT_AVAILABLE",
      },
      { status: 422 }
    );
  }

  // -------------------------------------------------------------------------
  // Successful transcript response
  // -------------------------------------------------------------------------

  const transcriptionMethod = whisperUsed
    ? "LOCAL_WHISPER"
    : "DETERMINISTIC";

  return Response.json(
    {
      message: "Sermon ready for analysis.",
      metadata,
      transcript: transcriptResult.data,
      transcriptionMethod,
    },
    { status: 200 }
  );
}

// ---------------------------------------------------------------------------
// GET — Retrieve sermons, individual sermon, or dashboard statistics
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest) {
  const url = new URL(request.url);

  const action = url.searchParams.get("action");
  const idParam = url.searchParams.get("id");

  if (action === "stats") {
    return handleGetStats(request);
  }

  if (action === "get") {
    if (!idParam || !/^\d+$/.test(idParam)) {
      return Response.json(
        { error: "A valid sermon ID is required." },
        { status: 400 }
      );
    }

    const sermonId = Number(idParam);

    if (!Number.isSafeInteger(sermonId) || sermonId <= 0) {
      return Response.json(
        { error: "Invalid sermon ID." },
        { status: 400 }
      );
    }

    return handleGetSermon(request, sermonId);
  }

  if (action === "list") {
    return handleListSermons(request);
  }

  return Response.json(
    { error: "Invalid or missing action." },
    { status: 400 }
  );
}

// ---------------------------------------------------------------------------
// GET STATS — Dashboard statistics
// ---------------------------------------------------------------------------

async function handleGetStats(request: NextRequest) {
  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in." },
      { status: 401 }
    );
  }

  try {
    const sermonResult = await withTimeoutQuery(
      () =>
        db.orm.public.Sermon
          .where({ userId: authUser.id })
          .aggregate((agg) => ({
            total: agg.count(),
          })),
      10_000,
      "sermon count"
    );

    const noteResult = await withTimeoutQuery(
      () =>
        db.orm.public.SavedNote
          .where({ userId: authUser.id })
          .aggregate((agg) => ({
            total: agg.count(),
          })),
      10_000,
      "note count"
    );

    return Response.json(
      {
        sermons: sermonResult.total,
        notes: noteResult.total,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[stats] Database error:", error);

    return Response.json(
      { error: "Failed to retrieve dashboard statistics." },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// SAVE SERMON — Authenticated
// ---------------------------------------------------------------------------

async function handleSaveSermon(
  body: unknown,
  request: NextRequest
) {
  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in to save sermons." },
      { status: 401 }
    );
  }

  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body)
  ) {
    return Response.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const safeBody = body as {
    metadata?: {
      videoId?: string;
      title?: string;
      speaker?: string;
      duration?: string;
      thumbnail?: string;
      publishedAt?: string;
    };
    transcript?: string;
    transcriptionMethod?: string;
  };

  const { metadata, transcript } = safeBody;

  if (
    !metadata ||
    typeof metadata !== "object" ||
    typeof metadata.videoId !== "string" ||
    typeof metadata.title !== "string" ||
    typeof transcript !== "string" ||
    !transcript.trim()
  ) {
    return Response.json(
      { error: "Invalid or incomplete sermon data." },
      { status: 400 }
    );
  }

  if (
    (metadata.speaker !== undefined && typeof metadata.speaker !== "string") ||
    (metadata.duration !== undefined && typeof metadata.duration !== "string") ||
    (metadata.thumbnail !== undefined && typeof metadata.thumbnail !== "string") ||
    (metadata.publishedAt !== undefined && typeof metadata.publishedAt !== "string") ||
    (safeBody.transcriptionMethod !== undefined &&
      typeof safeBody.transcriptionMethod !== "string")
  ) {
    return Response.json(
      { error: "Invalid sermon metadata." },
      { status: 400 }
    );
  }

  const videoId = getYouTubeVideoId(
    `https://www.youtube.com/watch?v=${metadata.videoId}`
  );

  const title = metadata.title.trim();

  if (!videoId || !title) {
    return Response.json(
      { error: "Invalid YouTube video ID or sermon title." },
      { status: 400 }
    );
  }

  let publishedAt: string | undefined;

  if (metadata.publishedAt) {
    const date = new Date(metadata.publishedAt);

    if (Number.isNaN(date.getTime())) {
      return Response.json(
        { error: "Invalid sermon publication date." },
        { status: 400 }
      );
    }

    publishedAt = date.toISOString();
  }

  try {
    // Check for an existing sermon belonging to this user
    const existing = await withTimeoutQuery(
      () => db.orm.public.Sermon.first({
        youtubeVideoId: videoId,
        userId: authUser.id,
      }),
      10_000,
      "sermon existence check"
    );

    let sermon;

    if (existing) {
      // Update only this user's sermon
      sermon = await withTimeoutQuery(
        () => db.orm.public.Sermon
          .where({
            id: existing.id,
            userId: authUser.id,
          })
          .update({
            title,
            speaker: metadata.speaker || "Unknown",
            transcript,
            transcriptionMethod:
              safeBody.transcriptionMethod || "DETERMINISTIC",
            duration: metadata.duration || undefined,
            thumbnailUrl: metadata.thumbnail || undefined,
            publishedAt,
          }),
        10_000,
        "sermon update"
      );
    } else {
      // Create a new sermon for this user
      sermon = await withTimeoutQuery(
        () => db.orm.public.Sermon.create({
          userId: authUser.id,
          youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
          youtubeVideoId: videoId,
          title,
          speaker: metadata.speaker || "Unknown",
          transcript,
          transcriptionMethod:
            safeBody.transcriptionMethod || "DETERMINISTIC",
          status: "ready",
          duration: metadata.duration || undefined,
          thumbnailUrl: metadata.thumbnail || undefined,
          publishedAt,
        }),
        10_000,
        "sermon create"
      );
    }

    if (!sermon) {
      throw new Error("Sermon could not be saved.");
    }

    console.log(
      `[save] Sermon ${existing ? "updated" : "saved"} for user ${authUser.id}:`,
      title
    );

    return Response.json(
      {
        message: "Sermon saved successfully.",
        sermonId: sermon.id,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[save] Database error:", error);

    return Response.json(
      { error: "Failed to save sermon to database." },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// GET SERMON — Retrieve one sermon belonging to the authenticated user
// ---------------------------------------------------------------------------

async function handleGetSermon(
  request: NextRequest,
  sermonId: number
) {
  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in." },
      { status: 401 }
    );
  }

  try {
    const sermon = await withTimeoutQuery(
      () => db.orm.public.Sermon.first({
        id: sermonId,
        userId: authUser.id,
      }),
      10_000,
      "sermon get"
    );

    if (!sermon) {
      return Response.json(
        { error: "Sermon not found." },
        { status: 404 }
      );
    }

    const notes = await withTimeoutQuery(
      () => db.orm.public.SavedNote
        .where({
          sermonId,
          userId: authUser.id,
        })
        .orderBy((n) => n.createdAt.desc())
        .all(),
      10_000,
      "sermon notes"
    );

    return Response.json(
      {
        sermon: {
          id: sermon.id,
          title: sermon.title,
          speaker: sermon.speaker,
          youtubeUrl: sermon.youtubeUrl,
          youtubeVideoId: sermon.youtubeVideoId,
          transcript: sermon.transcript,
          transcriptionMethod: sermon.transcriptionMethod,
          duration: sermon.duration,
          thumbnailUrl: sermon.thumbnailUrl,
          publishedAt: sermon.publishedAt,
          status: sermon.status,
          createdAt: sermon.createdAt,
          updatedAt: sermon.updatedAt,
        },

        notes: notes.map((note) => ({
          id: note.id,
          content: note.content,
          customTitle: note.customTitle,
          tags: note.tags,
          isPublic: note.isPublic,
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[get] Database error:", error);

    return Response.json(
      { error: "Failed to fetch sermon." },
      { status: 500 }
    );
  }
}

// ---------------------------------------------------------------------------
// LIST SERMONS — Retrieve all sermons belonging to the authenticated user
// ---------------------------------------------------------------------------

async function handleListSermons(request: NextRequest) {
  const authUser = await getAuthUser(request);

  if (!authUser) {
    return Response.json(
      { error: "You must be signed in." },
      { status: 401 }
    );
  }

  try {
    const sermons = await withTimeoutQuery(
      () => db.orm.public.Sermon
        .where({ userId: authUser.id })
        .orderBy((s) => s.createdAt.desc())
        .all(),
      10_000,
      "sermon list"
    );

    return Response.json(
      {
        sermons: sermons.map((sermon) => ({
          id: sermon.id,
          title: sermon.title,
          speaker: sermon.speaker,
          youtubeUrl: sermon.youtubeUrl,
          transcriptionMethod: sermon.transcriptionMethod,
          createdAt: sermon.createdAt,
          updatedAt: sermon.updatedAt,
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[list] Database error:", error);

    return Response.json(
      { error: "Failed to retrieve sermons." },
      { status: 500 }
    );
  }
}
