const BASE_URL = "http://localhost:3000";

async function login(email, password) {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Login failed.");
  }

  return data.accessToken;
}

async function testOwnership() {
  const emailA = process.env.SERMONAI_TEST_EMAIL;
  const passwordA = process.env.SERMONAI_TEST_PASSWORD;

  const emailB = process.env.SERMONAI_TEST_EMAIL_B;
  const passwordB = process.env.SERMONAI_TEST_PASSWORD_B;

  if (!emailA || !passwordA || !emailB || !passwordB) {
    throw new Error("Both users' test credentials are required.");
  }

  // Authenticate both users
  const tokenA = await login(emailA, passwordA);
  const tokenB = await login(emailB, passwordB);

  console.log("Both users authenticated successfully.");

  // User A creates a note
  const createResponse = await fetch(
    `${BASE_URL}/api/notes?action=create`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        content: "Ownership security test.",
        customTitle: "User A Private Note",
        tags: ["security-test"],
      }),
    }
  );

  const createdNote = await createResponse.json();

  console.log("User A create:", createResponse.status, createdNote);

  if (!createResponse.ok || !createdNote.noteId) {
    throw new Error("Could not create User A's test note.");
  }

  const noteId = createdNote.noteId;

  // User B attempts to delete User A's note
  const deleteResponse = await fetch(
    `${BASE_URL}/api/notes?id=${noteId}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${tokenB}`,
      },
    }
  );

  console.log("User B delete attempt:", deleteResponse.status);
  console.log("Response:", await deleteResponse.json());

  // User A checks whether the note still exists
  const listResponse = await fetch(
    `${BASE_URL}/api/notes?action=list`,
    {
      headers: {
        Authorization: `Bearer ${tokenA}`,
      },
    }
  );

  const listData = await listResponse.json();

  const noteStillExists = listData.notes?.some(
    (note) => note.id === noteId
  );

  console.log("User A can still access note:", noteStillExists);

  if (
    deleteResponse.status === 404 &&
    noteStillExists
  ) {
    console.log("PASS: Ownership protection works!");
  } else {
    console.log("FAIL: Ownership protection needs investigation.");
  }
}

testOwnership().catch(console.error);