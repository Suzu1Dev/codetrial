import assert from "node:assert/strict";
import {
  base,
  browserSuite,
  it,
  openPage,
  pollOnDemand,
  waitForText,
  waitForWords,
} from "./suite.js";
import { INVITE_STORAGE_KEY } from "../../web/peer-lib.js";
import { until } from "./wait.js";
browserSuite();
// Where site data is blocked, reading the `sessionStorage` global throws. The
// peer lobby used to name that global at module scope for the invite fragment,
// so the page never left "Checking account...".
const blockSessionStorage = (page) =>
  page.addInitScript(() => {
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw new DOMException("blocked", "SecurityError");
      },
    });
  });
const initial = {
  sessionId: "session-a",
  status: "pending",
  version: 1,
  you: { slot: 1 },
  members: [
    { slot: 0, login: "alice", identity: "a", entered: false, ready: false },
    { slot: 1, login: "bob", identity: "b", entered: false, ready: false },
  ],
  currentRound: null,
};
async function setup(
  t,
  account = {
    signedIn: true,
    peerEnabled: true,
    identityVerified: true,
    user: { login: "bob" },
  },
  session = initial,
) {
  const page = await openPage(t);
  await page.route("**/api/peer/profile", (route) =>
    route.fulfill({ json: { nickname: "Lucky7" } }),
  );
  await page.route("**/api/session", (route) =>
    route.fulfill({ json: account }),
  );
  await page.route("**/api/peer/sessions", (route) =>
    route.fulfill({
      json:
        route.request().method() === "POST"
          ? { ...session, inviteToken: "fresh" }
          : { sessions: [session] },
    }),
  );
  await page.route("**/api/peer/sessions/session-a", (route) =>
    route.fulfill({ json: session }),
  );
  return page;
}
it("a poll that works again clears the failure it reported", async (t) => {
  const page = await setup(t);
  await pollOnDemand(page);
  let down = false;
  await page.route("**/api/peer/sessions/session-a", (route) =>
    down
      ? route.fulfill({ status: 503, json: { code: "database_unavailable" } })
      : route.fulfill({ json: initial }),
  );
  await page.goto(`${base}/peer-lobby.html?session=session-a`);
  await page.locator("#peer-session").waitFor({ state: "visible" });
  await waitForWords(page, "#peer-status", "GitHub @bob");
  const poll = () => page.evaluate(() => window.poll());
  down = true;
  await poll();
  await waitForWords(page, "#peer-status", "The service is busy");
  down = false;
  await poll();
  await waitForWords(page, "#peer-status", "GitHub @bob");

  // A failure an action reported since is not the poll's to clear, though the
  // words are the same.
  down = true;
  await poll();
  await waitForWords(page, "#peer-status", "The service is busy");
  const held = Promise.withResolvers();
  await page.route("**/api/peer/sessions/session-a", async (route) => {
    await held.promise;
    await route.fulfill({ json: initial });
  });
  await page.route("**/session-a/enter", (route) =>
    route.fulfill({ status: 503, json: { code: "database_unavailable" } }),
  );
  const asked = page.waitForRequest("**/api/peer/sessions/session-a");
  await poll();
  await asked;
  const refused = page.waitForResponse("**/session-a/enter");
  await page.locator("#peer-enter").click();
  await (await refused).finished();
  const answered = page.waitForResponse("**/api/peer/sessions/session-a");
  held.resolve();
  await (await answered).finished();
  // Outwaits the page reading the answer, which should leave no trace.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  assert.match(
    await page.locator("#peer-action-status").textContent(),
    /The service is busy/,
  );
});
it("peer lobby keeps its hero stacked outside the home setup layout", async (t) => {
  const page = await setup(t);
  await page.goto(`${base}/peer-lobby.html`);
  for (const [width, height] of [
    [1280, 1000],
    [1280, 800],
    [375, 700],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await page.locator(".practice-hero").evaluate((hero) => {
      const badge = hero.querySelector(".practice-badge");
      const heading = hero.querySelector("h1");
      const lead = hero.querySelector("p");
      return {
        badge: badge.getBoundingClientRect().toJSON(),
        heading: heading.getBoundingClientRect().toJSON(),
        lead: lead.getBoundingClientRect().toJSON(),
        badgeMargin: parseFloat(getComputedStyle(badge).marginBottom),
        heroMargin: parseFloat(getComputedStyle(hero).marginBottom),
      };
    });
    for (const box of [layout.badge, layout.heading, layout.lead])
      assert.ok(box.width > 0 && box.height > 0, JSON.stringify(layout));
    assert.ok(
      layout.heading.top >= layout.badge.bottom,
      JSON.stringify(layout),
    );
    assert.ok(layout.lead.top >= layout.heading.bottom, JSON.stringify(layout));
    assert.ok(layout.badgeMargin > 0, JSON.stringify(layout));
    assert.ok(layout.heroMargin > 0, JSON.stringify(layout));
  }
});
it("signed-out invite survives fragment clearing and GitHub sign-in", async (t) => {
  const page = await setup(t, { signedIn: false });
  await page.route("**/api/login?next=peer-join", (route) =>
    route.fulfill({ contentType: "text/html", body: "Sign in" }),
  );
  await page.goto(`${base}/peer-lobby.html#invite=secret`);
  await page.waitForURL("**/api/login?next=peer-join");
  assert.equal(
    await page.evaluate(
      (key) => sessionStorage.getItem(key),
      INVITE_STORAGE_KEY,
    ),
    "secret",
  );
});
it("an invite link names site data when session storage is blocked", async (t) => {
  const page = await setup(t);
  await blockSessionStorage(page);
  await page.goto(`${base}/peer-lobby.html#invite=secret`);
  await waitForWords(page, "#peer-status", "Peer practice needs site data");
  assert.match(
    await page.locator("#peer-status").textContent(),
    /open the invite link again/,
  );
  assert.equal(new URL(page.url()).hash, "");
});
it("peer lobby names site data when session storage is blocked without an invite", async (t) => {
  const page = await setup(t);
  await blockSessionStorage(page);
  await page.goto(`${base}/peer-lobby.html`);
  await waitForWords(page, "#peer-status", "Peer practice needs site data");
  const statusText = await page.locator("#peer-status").textContent();
  assert.match(statusText, /^Peer practice needs site data/);
  assert.match(statusText, /reload this page/);
  assert.doesNotMatch(statusText, /open the invite link again/);
});
it("an invite link names site data when session storage refuses writes", async (t) => {
  const page = await setup(t);
  await page.addInitScript((key) => {
    const area = window.sessionStorage;
    const write = area.setItem.bind(area);
    area.setItem = (name, value) => {
      if (name === key) throw new DOMException("blocked", "SecurityError");
      return write(name, value);
    };
  }, INVITE_STORAGE_KEY);
  await page.goto(`${base}/peer-lobby.html#invite=secret`);
  await waitForWords(page, "#peer-status", "Peer practice needs site data");
  assert.match(
    await page.locator("#peer-status").textContent(),
    /open the invite link again/,
  );
  assert.equal(new URL(page.url()).hash, "");
});
it("signed-in invite accepted once and its token cleared", async (t) => {
  const page = await setup(t);
  let accepts = 0;
  await page.route("**/api/peer/invites/accept", (route) => {
    accepts++;
    assert.equal(route.request().postDataJSON().token, "secret");
    return route.fulfill({ json: initial });
  });
  await page.goto(`${base}/peer-lobby.html#invite=secret`);
  await page.locator("#peer-session").waitFor({ state: "visible" });
  await page.waitForFunction(
    () => !sessionStorage.getItem("codetrial:peerInvite"),
  );
  assert.equal(accepts, 1);
  assert.equal(new URL(page.url()).hash, "");
});
it("unavailable invitation explains recovery", async (t) => {
  const page = await setup(t);
  await page.route("**/api/peer/invites/accept", (route) =>
    route.fulfill({ status: 410, json: { code: "invite_unavailable" } }),
  );
  await page.goto(`${base}/peer-lobby.html#invite=expired`);
  await waitForWords(page, "#peer-status", "unavailable");
  assert.match(await page.locator("#peer-status").textContent(), /new link/);
  // A member who goes on to host is not left reading it.
  await createInvitation(page);
  await waitForWords(page, "#peer-status", "GitHub @bob");
});
it("a rejected invitation is forgotten, so a reload does not retry it", async (t) => {
  const page = await setup(t);
  let accepts = 0;
  await page.route("**/api/peer/invites/accept", (route) => {
    accepts++;
    return route.fulfill({ status: 410, json: { code: "invite_unavailable" } });
  });
  await page.goto(`${base}/peer-lobby.html#invite=expired`);
  await waitForWords(page, "#peer-status", "unavailable");
  assert.equal(
    await page.evaluate(
      (key) => sessionStorage.getItem(key),
      INVITE_STORAGE_KEY,
    ),
    null,
  );
  await page.reload();
  await page.locator("#peer-content").waitFor({ state: "visible" });
  assert.equal(accepts, 1, "a reload retried the dead invitation");
});
it("a failed session list read does not stop the session from polling", async (t) => {
  const page = await setup(t);
  let reads = 0;
  await page.route("**/api/peer/invites/accept", (route) =>
    route.fulfill({ json: initial }),
  );
  await page.route("**/api/peer/sessions/session-a", (route) => {
    reads++;
    return route.fulfill({ json: initial });
  });
  await page.route("**/api/peer/sessions", (route) =>
    route.fulfill({ status: 500, json: { code: "database_unavailable" } }),
  );
  await page.clock.install();
  await page.goto(`${base}/peer-lobby.html#invite=secret`);
  await page.locator("#peer-session").waitFor({ state: "visible" });
  await waitForWords(page, "#peer-list-status", "could not be loaded");
  const settled = reads;
  for (let tick = 0; reads === settled && tick < 10; tick++) {
    await page.clock.runFor(5000);
    // Yield so the poll's fetch response is handled before the next tick.
    await page.waitForTimeout(50);
  }
  assert.ok(reads > settled, "the session was never polled again");
});
it("a session that appears is announced in words and takes focus", async (t) => {
  const page = await setup(t);
  await page.route("**/api/peer/invites/accept", (route) =>
    route.fulfill({ json: initial }),
  );
  await page.goto(`${base}/peer-lobby.html#invite=secret`);
  await page.locator("#peer-session").waitFor({ state: "visible" });
  assert.equal(
    await page.evaluate(() => document.activeElement?.id),
    "session-title",
  );
  assert.equal(
    await page.locator("#peer-session-status").textContent(),
    "Waiting for you both to enter and get ready.",
  );
  assert.equal(
    await page.locator("#peer-session-status").getAttribute("role"),
    "status",
  );
});

it("the round length field stops at the longest round the server accepts", async (t) => {
  const page = await setup(t, {
    signedIn: true,
    peerEnabled: true,
    peerMaxRoundMinutes: 45,
    identityVerified: true,
    user: { login: "bob" },
  });
  await page.goto(`${base}/peer-lobby.html`);
  await page.locator("#peer-content").waitFor({ state: "visible" });
  assert.equal(
    await page.locator('[name="roundMinutes"]').getAttribute("max"),
    "45",
  );
});

for (const fails of [false, true])
  it(`a poll of the session left behind that ${fails ? "fails" : "answers"} does not undo a new one`, async (t) => {
    const page = await setup(t);
    await pollOnDemand(page);
    await page.goto(`${base}/peer-lobby.html?session=session-a`);
    await page.locator("#peer-session").waitFor({ state: "visible" });
    let release;
    const held = new Promise((resolve) => (release = resolve));
    let answered;
    const done = new Promise((resolve) => (answered = resolve));
    await page.route("**/api/peer/sessions/session-a", async (route) => {
      await held;
      await route.fulfill(
        fails
          ? { status: 503, json: { code: "database_unavailable" } }
          : { json: initial },
      );
      answered();
    });
    await page.route("**/api/peer/sessions", (route) =>
      route.fulfill({
        json:
          route.request().method() === "POST"
            ? {
                ...initial,
                sessionId: "session-b",
                you: { slot: 0 },
                members: initial.members.slice(0, 1),
                inviteToken: "fresh",
              }
            : { sessions: [initial] },
      }),
    );
    // Never answered, so no later poll repairs what the held one wrote.
    await page.route("**/api/peer/sessions/session-b", () => {});
    const polled = page.waitForRequest("**/api/peer/sessions/session-a");
    await page.evaluate(() => window.poll());
    await polled;
    await page.evaluate(() =>
      document.querySelector("#peer-create").requestSubmit(),
    );
    const link = () =>
      page.locator("#peer-open-interview").getAttribute("href");
    await page.waitForFunction(() =>
      document.querySelector("#peer-open-interview").href.includes("session-b"),
    );
    await waitForWords(page, "#peer-action-status", "Invitation created.");
    release();
    await done;
    // The fulfilled poll still has its body read in the page. A tick sends the
    // next poll only once that one has let go, after it chose not to render.
    let followed = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/peer/sessions/session-b")) followed++;
    });
    await until(async () => {
      if (followed > 0) return true;
      await page.evaluate(() => window.poll());
      return false;
    }, "a poll after the held one let go");
    assert.match(await link(), /session-b/);
    assert.match(
      await page.locator("#peer-status").textContent(),
      /GitHub @bob/,
    );
  });

const hosted = {
  ...initial,
  you: { slot: 0 },
  members: initial.members.slice(0, 1),
};
/// A lobby whose member hosts the session, once it is created.
const hostLobby = (t) => setup(t, undefined, hosted);
const createInvitation = (page) =>
  page.getByRole("button", { name: "Create an invitation instead" }).click();
it("a slow or failed list read does not hold up or undo a new invitation", async (t) => {
  const page = await hostLobby(t);
  await pollOnDemand(page);
  await page.goto(`${base}/peer-lobby.html`);
  await page.locator("#peer-session-list a").waitFor();
  const reads = [];
  await page.route("**/api/peer/sessions", (route) =>
    route.request().method() === "POST" ? route.fallback() : reads.push(route),
  );
  const create = async (count) => {
    await createInvitation(page);
    await until(() => reads.length === count, `list read ${count}`);
    await waitForWords(page, "#peer-action-status", "Invitation created.");
  };
  await create(1);
  // The session's buttons work without waiting for the list.
  const revoked = page.waitForRequest("**/session-a/invite");
  await page.locator("#peer-revoke").click();
  await revoked;
  await reads[0].fulfill({ status: 503, json: { code: "at_capacity" } });
  await waitForWords(page, "#peer-list-status", "could not be loaded");
  assert.doesNotMatch(
    await page.locator("main").textContent(),
    /All practice rooms/,
  );

  // The next poll retries it.
  await page.evaluate(() => window.poll());
  await until(() => reads.length === 2, "the list read again");
  await reads[1].fulfill({ json: { sessions: [hosted] } });
  await waitForText(page, "#peer-list-status", "");

  // Of two reads under way, the later one stands whichever ends last.
  await create(3);
  await create(4);
  const list = page.locator("#peer-session-list");
  await reads[3].fulfill({ json: { sessions: [hosted, hosted] } });
  await until(async () => (await list.locator("a").count()) === 2, "the list");
  const older = page.waitForResponse("**/api/peer/sessions");
  await reads[2].fulfill({ json: { sessions: [] } });
  await (await older).finished();
  // Outwaits the page reading the answer, which should leave no trace.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  assert.equal(await list.locator("a").count(), 2);
});
it("a failed list read does not hide that a partner was matched", async (t) => {
  const page = await setup(t);
  await page.route("**/api/peer/lobby", (route) =>
    route.fulfill({ json: { you: { sessionId: "session-a" } } }),
  );
  await page.route("**/api/peer/sessions", (route) =>
    route.fulfill({ status: 503, json: { code: "database_unavailable" } }),
  );
  await page.goto(`${base}/peer-lobby.html`);
  await waitForWords(page, "#peer-list-status", "could not be loaded");
  assert.match(
    await page.locator("#peer-presence-status").textContent(),
    /You are matched/,
  );
});
/// Waits for `words` at `selector`, then requires the whole line on screen.
async function readsOnScreen(page, selector, words) {
  await waitForWords(page, selector, words);
  const onScreen = await page.locator(selector).evaluate((line) => {
    const { top, bottom } = line.getBoundingClientRect();
    return top >= 0 && bottom > top && bottom <= innerHeight;
  });
  assert.ok(onScreen, `"${words}" is off screen`);
}
for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [390, 844],
])
  it(`an action answers beside its button at ${width}x${height}`, async (t) => {
    const page = await hostLobby(t);
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height });
    await page.goto(`${base}/peer-lobby.html`);
    await createInvitation(page);
    await readsOnScreen(page, "#peer-action-status", "Invitation created.");

    const refusal = (code) => (route) =>
      route.fulfill({ status: 409, json: { code } });
    await page.route("**/api/peer/sessions", refusal("too_many_invitations"));
    await createInvitation(page);
    await readsOnScreen(page, "#peer-create-status", "too many invitations");
    // Each action leaves only its own answer on the page.
    await waitForText(page, "#peer-action-status", "");

    await page.locator("#peer-copy").click();
    await readsOnScreen(page, "#peer-action-status", "Invitation link copied.");
    await waitForText(page, "#peer-create-status", "");
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      `${base}/peer-lobby#invite=fresh`,
    );

    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
    });
    await page.locator("#peer-copy").click();
    await readsOnScreen(page, "#peer-action-status", "Could not copy");
    // Focused and selected, so the copy shortcut takes the link.
    const selected = await page
      .locator("#peer-invite-link:focus")
      .evaluate((field) => field.selectionEnd - field.selectionStart);
    assert.equal(selected, `${base}/peer-lobby#invite=fresh`.length);

    await page.route("**/session-a/enter", refusal("waiting_for_partner"));
    await page.locator("#peer-enter").click();
    await readsOnScreen(page, "#peer-action-status", "Waiting for your");
  });
it("each action names what it did until the session changes", async (t) => {
  const page = await hostLobby(t);
  await pollOnDemand(page);
  const answers = (path, answer) =>
    page.route(`**/api/peer/${path}`, (route) =>
      route.fulfill({ json: answer(route.request().url()) }),
    );
  const alone = (entered) => ({
    ...hosted,
    members: [{ ...hosted.members[0], entered }],
  });
  const poll = () => page.evaluate(() => window.poll());
  const says = (words) => waitForWords(page, "#peer-action-status", words);
  let matched = false;
  await answers("lobby", () => ({ you: { sessionId: matched && sessionId } }));
  const sessionId = "session-b";
  await answers("sessions/session-b", () => ({ ...initial, sessionId }));
  await answers("sessions/session-a/*", (url) => alone(!url.endsWith("leave")));
  await page.goto(`${base}/peer-lobby.html`);
  await createInvitation(page);
  await says("Invitation created.");
  for (const [button, words] of [
    ["enter", "You have entered."],
    ["leave", "You have left."],
    ["regenerate", "The old link no longer works."],
    ["revoke", "Invitation revoked."],
  ]) {
    await page.locator(`#peer-${button}`).click();
    await says(words);
  }
  // Changed elsewhere: left from another tab, then started.
  for (const [answer, button, words] of [
    [alone(false), "enter", "You have entered."],
    [{ ...alone(true), status: "active" }, "leave", "You have left."],
  ]) {
    await answers("sessions/session-a", () => answer);
    await poll();
    await waitForText(page, "#peer-action-status", "");
    await page.locator(`#peer-${button}`).click();
    await says(words);
  }
  // Pressed and disabled, Leave is still where Tab goes on from.
  await page.keyboard.press("Tab");
  await page.locator("#peer-cancel:focus").waitFor();

  // A conflict draws the session it speaks of, so no poll takes its words.
  await answers("sessions/session-a", () => initial);
  await page.route("**/session-a/cancel", (route) =>
    route.fulfill({ status: 409, json: { code: "version_conflict" } }),
  );
  await page.locator("#peer-cancel").click();
  await says("Showing the latest.");
  await waitForText(page, "#peer-members", "alice and bob");
  matched = true;
  await poll();
  await waitForText(page, "#peer-action-status", "");
});
