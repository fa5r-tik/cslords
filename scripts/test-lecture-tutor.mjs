/**
 * End-to-End Verification Script for CS Lords AI Lecture Tutor & Document Understanding
 * Tests real PDF extraction from Google Drive, caching, page references, MCQs,
 * missing-concept honesty, SSRF blocking, mastery guard, and student isolation.
 * Usage: node scripts/test-lecture-tutor.mjs [baseUrl]
 */

const BASE = (process.argv[2] || "http://127.0.0.1:3011").replace(/\/$/, "");
const DS_LEC1_ID = "5c9492ba-a3e1-416b-805a-7802a8494354";

function parseCookies(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

async function postJson(cookieJar, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookieJar.cookie ? { Cookie: cookieJar.cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  const sc = parseCookies(r);
  if (sc) cookieJar.cookie = sc;
  return { status: r.status, data: await r.json() };
}

async function run() {
  const studentA = { cookie: "" };
  const studentB = { cookie: "" };
  let passed = 0;
  let failed = 0;

  function check(name, cond, detail = "") {
    if (cond) {
      passed++;
      console.log(`PASS: ${name}${detail ? ` (${detail})` : ""}`);
    } else {
      failed++;
      console.error(`FAIL: ${name}${detail ? ` (${detail})` : ""}`);
    }
  }

  // Test A: Real PDF download, extraction, chunking, and outline from Google Drive
  const proc1 = await postJson(studentA, "/api/assistant/lectures", {
    action: "process",
    fileId: DS_LEC1_ID,
  });
  check(
    "Lecture 1 PDF Download & Extraction",
    proc1.status === 200 && proc1.data.ok && proc1.data.document?.total_pages > 10 && proc1.data.document?.file_format === "pdf",
    `pages=${proc1.data.document?.total_pages}, format=${proc1.data.document?.file_format}`
  );

  // Test B: Second call uses cached processing (Test 10)
  const proc2 = await postJson(studentA, "/api/assistant/lectures", {
    action: "process",
    fileId: DS_LEC1_ID,
  });
  check("Lecture Cache Hit on Repeat Request", proc2.status === 200 && proc2.data.cached === true, `cached=${proc2.data.cached}`);

  // Test 1 & 5: Student asks to explain Lecture 1 of Data Structures in Egyptian Arabic
  const t1 = await postJson(studentA, "/api/assistant/chat", {
    message: "اشرحلي المحاضرة الأولى في Data Structures بالمصري.",
    stream: false,
  });
  const convId = t1.data?.conversation?.id;
  const r1 = t1.data?.assistantMessage?.content || "";
  check(
    "Test 1 & 5 (Explain Existing PDF Lecture in Egyptian Arabic)",
    t1.status === 200 && /[\u0600-\u06FF]/.test(r1) && /template|vector|stack|page/i.test(r1),
    r1.slice(0, 120)
  );

  // Test 2 & 14: Student asks for a specific page with source reference
  const t2 = await postJson(studentA, "/api/assistant/chat", {
    conversationId: convId,
    activeLectureFileId: DS_LEC1_ID,
    message: "اشرحلي صفحة 5 بالتفصيل واذكر رقم الصفحة.",
    stream: false,
  });
  const r2 = t2.data?.assistantMessage?.content || "";
  check(
    "Test 2 & 14 (Specific Page Explanation & Citation)",
    t2.status === 200 && (/5/.test(r2) || /page/i.test(r2)),
    r2.slice(0, 120)
  );

  // Test 3: Lecture Summary
  const t3 = await postJson(studentA, "/api/assistant/chat", {
    conversationId: convId,
    activeLectureFileId: DS_LEC1_ID,
    message: "لخصلي المحاضرة دي في نقاط منظمة.",
    stream: false,
  });
  check("Test 3 (Lecture Summary)", t3.status === 200 && (t3.data?.assistantMessage?.content || "").length > 80);

  // Test 4: Interactive MCQs from actual lecture
  const quiz = await postJson(studentA, "/api/assistant/lectures", {
    action: "quiz",
    fileId: DS_LEC1_ID,
    count: 4,
  });
  check(
    "Test 4 (Grounded MCQ Generator)",
    quiz.status === 200 && quiz.data.ok && Array.isArray(quiz.data.data?.questions) && quiz.data.data.questions.length >= 3,
    `questions=${quiz.data.data?.questions?.length}`
  );

  // Test 6 & 7: Follow-up question about concept NOT in the document
  const t7 = await postJson(studentA, "/api/assistant/chat", {
    conversationId: convId,
    activeLectureFileId: DS_LEC1_ID,
    message: "هل المحاضرة دي فيها شرح Kubernetes و Docker؟",
    stream: false,
  });
  const r7 = t7.data?.assistantMessage?.content || "";
  check(
    "Test 6 & 7 (Follow-up & Honest Missing-Concept Response)",
    t7.status === 200 && /مش|لا|غير موجود|not found|doesn't|does not/i.test(r7),
    r7.slice(0, 120)
  );

  // Test 9 (Mastery Guard): Refuse mastered status if quiz score < 80%
  const guardFail = await postJson(studentA, "/api/assistant/lectures", {
    action: "progress",
    fileId: DS_LEC1_ID,
    status: "mastered",
    quizScore: 1,
    quizTotal: 4,
  });
  check(
    "Mastery Guard (Blocks mastered when score < 80%)",
    guardFail.status === 200 && guardFail.data.progress?.status !== "mastered",
    `status=${guardFail.data.progress?.status}`
  );

  // Test 12 (Isolation): Student B sees not_started for Student A's studied lecture
  const bProgRes = await fetch(`${BASE}/api/assistant/lectures?fileId=${DS_LEC1_ID}`, {
    headers: studentB.cookie ? { Cookie: studentB.cookie } : {},
  }).then((r) => r.json());
  check(
    "Student Isolation on Lecture Progress",
    bProgRes.progress?.status === "not_started" && bProgRes.progress?.quiz_score === undefined,
    `studentB_status=${bProgRes.progress?.status}`
  );

  // Test 8 (Invalid / Non-catalog file ID rejected safely without SSRF)
  const badFile = await postJson(studentA, "/api/assistant/lectures", {
    action: "process",
    fileId: "00000000-0000-0000-0000-000000000000",
  });
  check("Invalid/Non-Catalog File Blocked", badFile.status === 404 && badFile.data.ok === false, `status=${badFile.status}`);

  // Cleanup Student A's test conversation
  if (convId) {
    await fetch(`${BASE}/api/assistant/conversations?id=${encodeURIComponent(convId)}`, {
      method: "DELETE",
      headers: { Cookie: studentA.cookie },
    });
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
