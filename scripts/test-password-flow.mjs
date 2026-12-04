// v3 — clean test, unique phone numbers per run, proper cookie handling
const BASE = "http://localhost:3000";
const RUN = Date.now().toString().slice(-6);
const PHONE = `139${RUN.padStart(8, "0")}`;      // unique per run
const PHONE_NO_Q = `138${RUN.padStart(8, "0")}`; // unique per run
const INITIAL = "initial123";
const RESET = "reset456";
const FINAL = "final789";

const C = { c: "\x1b[36m", g: "\x1b[32m", r: "\x1b[31m", y: "\x1b[33m", m: "\x1b[90m", z: "\x1b[0m" };
const log = (s, c) => console.log(`${c || ""}${s}${C.z}`);

let pass = 0, fail = 0;
async function api(name, path, opts = {}, expectStatus = 200) {
  log(`\n>>> ${name}`, C.c);
  log(`    ${opts.method || "GET"} ${path}`, C.m);
  try {
    const res = await fetch(BASE + path, {
      method: opts.method || "GET",
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      redirect: "manual",
    });
    const text = await res.text();
    const status = res.status;
    const ok = status === expectStatus;
    ok ? pass++ : fail++;
    log(`    Status: ${status} (expect ${expectStatus})`, ok ? C.g : C.r);
    if (!ok) log(`    ✗ Expected ${expectStatus}`, C.r);
    if (text) {
      const short = text.length > 200 ? text.slice(0, 200) + "…" : text;
      log(`    Body: ${short}`, C.m);
    }
    return { status, text, headers: Object.fromEntries(res.headers.entries()) };
  } catch (e) { fail++; log(`    ✗ ${e.message}`, C.r); return null; }
}

async function run() {
  log(`\nTest phones: ${PHONE}  ${PHONE_NO_Q}`, C.y);

  // 1. Register with security question
  log("\n========== 1. Register with security question ==========", C.y);
  await api("register", "/api/auth/register", {
    method: "POST", body: { account: PHONE, password: INITIAL, nickname: "ft", securityQuestion: "city?", securityAnswer: "beijing" },
  }, 201);

  // 2. Duplicate
  log("\n========== 2. Duplicate → 409 ==========", C.y);
  await api("dup", "/api/auth/register", {
    method: "POST", body: { account: PHONE, password: INITIAL },
  }, 409);

  // 3. One-sided security → 400
  log("\n========== 3. One-sided → 400 ==========", C.y);
  await api("onesided", "/api/auth/register", {
    method: "POST", body: { account: PHONE_NO_Q, password: "654321", securityQuestion: "q?" },
  }, 400);

  // 4. Forgot → get question
  log("\n========== 4. Forgot password ==========", C.y);
  const forgot = await api("forgot", "/api/auth/forgot-password", {
    method: "POST", body: { account: PHONE },
  }, 200);

  // 5. Unknown account
  log("\n========== 5. Unknown account → 400 ==========", C.y);
  await api("unknown", "/api/auth/forgot-password", {
    method: "POST", body: { account: "13900000000" },
  }, 400);

  // 6. Reset wrong answer
  log("\n========== 6. Reset wrong → 400 ==========", C.y);
  await api("reset-wrong", "/api/auth/reset-password", {
    method: "POST", body: { account: PHONE, securityAnswer: "chongqing", newPassword: RESET },
  }, 400);

  // 7. Reset correct
  log("\n========== 7. Reset correct → 200 ==========", C.y);
  await api("reset-ok", "/api/auth/reset-password", {
    method: "POST", body: { account: PHONE, securityAnswer: "beijing", newPassword: RESET },
  }, 200);

  // 8. Reset too short
  log("\n========== 8. Too short → 400 ==========", C.y);
  await api("reset-short", "/api/auth/reset-password", {
    method: "POST", body: { account: PHONE, securityAnswer: "beijing", newPassword: "123" },
  }, 400);

  // 9. Register NO security
  log("\n========== 9. Register no security ==========", C.y);
  await api("register-noq", "/api/auth/register", {
    method: "POST", body: { account: PHONE_NO_Q, password: "nopass123", nickname: "noq" },
  }, 201);

  // 10. Forgot no security
  log("\n========== 10. Forgot no security → 400 ==========", C.y);
  await api("forgot-noq", "/api/auth/forgot-password", {
    method: "POST", body: { account: PHONE_NO_Q },
  }, 400);

  // 11. Change unauth
  log("\n========== 11. Change unauth → 401 ==========", C.y);
  await api("change-unauth", "/api/auth/change-password", {
    method: "POST", body: { currentPassword: RESET, newPassword: FINAL },
  }, 401);

  // 12. Invalid account format
  log("\n========== 12. Invalid format → 400 ==========", C.y);
  await api("invalid", "/api/auth/forgot-password", {
    method: "POST", body: { account: "not-valid" },
  }, 400);

  // 13. Empty body
  log("\n========== 13. Empty → 400 ==========", C.y);
  await api("empty", "/api/auth/forgot-password", {
    method: "POST", body: {},
  }, 400);

  // ---- Session tests ----
  log("\n========== 14. Get session (collect cookies) ==========", C.y);
  const form = new URLSearchParams();
  form.set("account", PHONE);
  form.set("password", RESET);
  const loginRes = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: BASE },
    body: form.toString(),
    redirect: "manual",
  });

  // Collect ALL set-cookie headers
  const cookies = [];
  const setCookieHeader = loginRes.headers.getSetCookie
    ? loginRes.headers.getSetCookie()
    : (loginRes.headers.get("set-cookie") || "").split(",").map(s => s.trim()).filter(Boolean);
  setCookieHeader.forEach(c => cookies.push(c.split(";")[0]));
  const cookieHeader = cookies.join("; ");
  log(`    Status: ${loginRes.status}  Cookies: [${cookies.join(", ")}]`, C.m);

  if (cookies.length > 0) {
    // 15. Change password WITH session
    log("\n========== 15. Change with session → 200 ==========", C.y);
    await api("change-ok", "/api/auth/change-password", {
      method: "POST", headers: { Cookie: cookieHeader }, body: { currentPassword: RESET, newPassword: FINAL },
    }, 200);

    // 16. Change wrong old
    log("\n========== 16. Change wrong old → 400 ==========", C.y);
    await api("change-wrong", "/api/auth/change-password", {
      method: "POST", headers: { Cookie: cookieHeader }, body: { currentPassword: "badpass", newPassword: FINAL },
    }, 400);

    // 17. Change same as old
    log("\n========== 17. Change same → 400 ==========", C.y);
    await api("change-same", "/api/auth/change-password", {
      method: "POST", headers: { Cookie: cookieHeader }, body: { currentPassword: FINAL, newPassword: FINAL },
    }, 400);
  } else {
    log("    SKIP — no cookies set during login", C.y);
    fail += 3; // count the 3 tests we couldn't run
  }

  // ---- Summary ----
  log("\n=================================", fail ? C.r : C.g);
  log(`  PASS: ${pass}   FAIL: ${fail}`, fail ? C.r : C.g);
  log("=================================\n", C.y);
  process.exit(fail > 0 ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
