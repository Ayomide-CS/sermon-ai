const BASE_URL = "http://localhost:3000";

async function testUpdateNote() {
  const email = process.env.SERMONAI_TEST_EMAIL;
  const password = process.env.SERMONAI_TEST_PASSWORD;

  if (!email || !password) {
    throw new Error("Test credentials are missing.");
  }

  // Authenticate
  const loginResponse = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const loginData = await loginResponse.json();

  if (!loginResponse.ok) {
    throw new Error(loginData.error || "Login failed.");
  }

  console.log("Login successful!");

  // Update note
  const updateResponse = await fetch(
    `${BASE_URL}/api/notes?action=update`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginData.accessToken}`,
      },
      body: JSON.stringify({
        id: 1,
        customTitle: "My Updated Bible Study Note",
        content:
          "Faith is demonstrated through obedience. Hearing God's Word must lead to practical action.",
        tags: ["faith", "obedience", "Christian Living"],
      }),
    }
  );

  const updateData = await updateResponse.json();

  console.log("HTTP Status:", updateResponse.status);
  console.log("Response:", updateData);
}

testUpdateNote().catch(console.error);