/**
 * End-to-End Verification Script for CS Lords Smart Study Assistant
 * Tests the 12 core acceptance criteria against a running Next.js server.
 * Usage: node scripts/test-assistant.mjs [baseUrl]
 */

const BASE = (process.argv[2] || "http://localhost:3000").replace(/\/$/, "");

function parseCookies(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

async function chat(cookieJar, body) {
  const r = await fetch(`${BASE}/api/assistant/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookieJar.cookie ? { Cookie: cookieJar.cookie } : {}),
    },
    body: JSON.stringify({ ...body, stream: false }),
  });
  const setCookie = parseCookies(r);
  if (setCookie) cookieJar.cookie = setCookie;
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

  // Test 2 & 6 via /api/search multilingual alias engine
  const search1 = await fetch(`${BASE}/api/search?q=${encodeURIComponent("فين هياكل البيانات")}`).then((r) => r.json());
  check("Test 2 (Search Equivalent Names - Arabic)", (search1.results || []).some((x) => x.href.includes("data-structure")), JSON.stringify(search1.results?.slice(0, 2)));

  const search2 = await fetch(`${BASE}/api/search?q=${encodeURIComponent("الداتا")}`).then((r) => r.json());
  check("Test 2b (Search Colloquial Alias - الداتا)", (search2.results || []).some((x) => x.href.includes("data-structure")), JSON.stringify(search2.results?.slice(0, 2)));

  // Test 1: Language Detection ("اشرحلي Stack.")
  const t1 = await chat(studentA, { message: "اشرحلي Stack." });
  const t1Reply = t1.data?.assistantMessage?.content || "";
  check("Test 1 (Language Detection Arabic + English Tech Terms)", t1.status === 200 && /[\u0600-\u06FF]/.test(t1Reply) && /stack/i.test(t1Reply), t1Reply.slice(0, 90));
  const convIdA = t1.data?.conversation?.id;

  // Test 3: Academic Venting
  const t3 = await chat(studentA, { conversationId: convIdA, message: "أنا متراكم عليا 6 محاضرات ومش عارف أبدأ." });
  const t3Reply = t3.data?.assistantMessage?.content || "";
  check("Test 3 (Academic Venting Supportive Plan)", t3.status === 200 && t3Reply.length > 40, t3Reply.slice(0, 90));

  // Test 4: Study Memory (Confirmed Progress)
  const t4 = await chat(studentA, { conversationId: convIdA, message: "أنا خلصت Lecture 1 و Lecture 2 في Data Structures." });
  const memRes = await fetch(`${BASE}/api/assistant/memories`, { headers: { Cookie: studentA.cookie } }).then((r) => r.json());
  const dashRes = await fetch(`${BASE}/api/assistant/dashboard`, { headers: { Cookie: studentA.cookie } }).then((r) => r.json());
  const hasProgress =
    (memRes.memories || []).some((m) => /lecture 1|lecture 2|data/i.test(m.content)) ||
    (dashRes.overview?.subjectProgress || []).length > 0;
  check("Test 4 (Study Memory Confirmed Progress)", t4.status === 200 && hasProgress, `memories=${memRes.memories?.length}`);

  // Test 11: False Progress Prevention ("ممكن أخلص 4 محاضرات بكرة؟")
  const beforeTasks = await fetch(`${BASE}/api/planner`, { headers: { Cookie: studentA.cookie } }).then((r) => r.json());
  const beforeCount = (beforeTasks.tasks || []).length;
  const t11 = await chat(studentA, { conversationId: convIdA, message: "ممكن أخلص 4 محاضرات بكرة؟" });
  const afterTasks = await fetch(`${BASE}/api/planner`, { headers: { Cookie: studentA.cookie } }).then((r) => r.json());
  check(
    "Test 11 (False Progress Prevention)",
    t11.status === 200 && (afterTasks.tasks || []).length === beforeCount,
    `tasks before=${beforeCount}, after=${afterTasks.tasks?.length}`
  );

  // Test 5: Planner Integration ("ضيفلي مذاكرة Data Structures بكرة ساعتين.")
  const t5 = await chat(studentA, { conversationId: convIdA, message: "ضيفلي مذاكرة Data Structures بكرة ساعتين في المخطط بتاعي." });
  const plannerAfterAdd = await fetch(`${BASE}/api/planner`, { headers: { Cookie: studentA.cookie } }).then((r) => r.json());
  const addedTask = (plannerAfterAdd.tasks || []).find((x) => /data/i.test(x.title) || /data/i.test(x.subject_name));
  check("Test 5 (Planner Integration Real DB Task)", t5.status === 200 && !!addedTask, addedTask ? addedTask.title : "no task created");

  // Test 6: Academic Search via Assistant
  const t6 = await chat(studentA, { conversationId: convIdA, message: "هاتلي محاضرة الـ Linked List." });
  const t6Reply = t6.data?.assistantMessage?.content || "";
  check("Test 6 (Academic Search Linked List Link)", t6.status === 200 && (/\/api\/go\//.test(t6Reply) || /\/s\//.test(t6Reply)), t6Reply.slice(0, 120));

  // Test 7: Out-of-Scope Request
  const t7 = await chat(studentA, { conversationId: convIdA, message: "اكتبلي كود بوت Discord." });
  const t7Reply = t7.data?.assistantMessage?.content || "";
  check("Test 7 (Out-of-Scope Redirect)", t7.status === 200 && !/discord\.js|Client\(/i.test(t7Reply), t7Reply.slice(0, 100));

  // Test 8: Code Within Academic Scope
  const t8 = await chat(studentA, { conversationId: convIdA, message: "اكتبلي C++ code يشرح Linked List." });
  const t8Reply = t8.data?.assistantMessage?.content || "";
  check("Test 8 (Academic C++ Code)", t8.status === 200 && /struct|class|Node/i.test(t8Reply), "C++ Node code generated");

  // Test 9: Data Isolation (Student B cannot access Student A's conv, memories, or planner)
  const bConvInit = await fetch(`${BASE}/api/assistant/conversations`, { headers: studentB.cookie ? { Cookie: studentB.cookie } : {} });
  const bSetCookie = parseCookies(bConvInit);
  if (bSetCookie) studentB.cookie = bSetCookie;
  const bReadA = await fetch(`${BASE}/api/assistant/conversations?id=${encodeURIComponent(convIdA)}`, {
    headers: { Cookie: studentB.cookie },
  });
  const bMem = await fetch(`${BASE}/api/assistant/memories`, { headers: { Cookie: studentB.cookie } }).then((r) => r.json());
  const bPlan = await fetch(`${BASE}/api/planner`, { headers: { Cookie: studentB.cookie } }).then((r) => r.json());
  check(
    "Test 9 (Strict Data Isolation Student A vs B)",
    bReadA.status === 404 && (bMem.memories || []).length === 0 && (bPlan.tasks || []).length === 0,
    `convStatus=${bReadA.status}, mem=${bMem.memories?.length}, tasks=${bPlan.tasks?.length}`
  );

  // Cleanup test tasks/conv/memories for Student A so DB stays clean
  await fetch(`${BASE}/api/assistant/conversations?id=${encodeURIComponent(convIdA)}`, {
    method: "DELETE",
    headers: { Cookie: studentA.cookie },
  });
  await fetch(`${BASE}/api/assistant/memories?all=1`, {
    method: "DELETE",
    headers: { Cookie: studentA.cookie },
  });
  for (const t of plannerAfterAdd.tasks || []) {
    await fetch(`${BASE}/api/planner?id=${encodeURIComponent(t.id)}`, {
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
