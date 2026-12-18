'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const { group, openStore, parseGroups, prepare, fail, logo, exportPhotos } = require('./lib/store.cjs');
const { createPlanner } = require('./lib/planner.cjs');
const { createVision } = require('./lib/vision.cjs');
const { operate } = require('./lib/browser.cjs');
const { forGroup } = require('./lib/copy.cjs');
const { requireProfile } = require('./lib/guard.cjs');
const { createDelivery } = require('./lib/delivery.cjs');
const { createServices } = require('./lib/services.cjs');
const ai = require('./lib/ai.cjs');
const slots = require('./ui/slots.js');
const { createTransfer } = require('./lib/transfer.cjs');
const { createInbox } = require('./lib/inbox.cjs');
const { renderFile } = require('./lib/recognize.cjs');
const { chooseFolder, openFolder } = require('./lib/choose-folder.cjs');
const ui = pathToFileURL(path.join(__dirname, 'ui', 'index.html')).href;
const demoURL = pathToFileURL(path.join(__dirname, 'ui', 'demo.html')).href;
function brief(e) {
  if (e.name === 'TimeoutError') return 'Trình duyệt phản hồi quá lâu. Kiểm tra tab đang mở.';
  if (/closed|destroyed|navigation|net::ERR_|page\.|locator\./i.test(e.message))
    return 'Trang đã đóng, đổi giao diện hoặc mất kết nối. Kiểm tra tab đang mở.';
  return e.message.slice(0, 270);
}
async function launch({
  dataDir = path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'VuDatAgent'),
  test = false,
  draftOnly = false,
  background = false,
  tray = false,
  handoff = false,
  report = () => {},
} = {}) {
  const store = openStore(dataDir);
  const { db } = store;
  const noWindow = test || background;
  const options = {
    headless: noWindow,
    chromiumSandbox: true,
    viewport: noWindow ? { width: 1366, height: 900 } : null,
    acceptDownloads: false,
    args: noWindow ? [] : ['--start-maximized', '--no-first-run', '--no-default-browser-check'],
  };
  const browserPath = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ]
    .filter(Boolean)
    .flatMap((base) =>
      ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map((part) =>
        path.join(base, part)
      )
    )
    .find((f) => fs.existsSync(f));
  if (!browserPath) fail('Không tìm thấy Chrome hoặc Edge trên máy.');
  let ctx;
  try {
    ctx = await chromium.launchPersistentContext(path.join(dataDir, 'TrinhDuyet'), {
      ...options,
      executablePath: browserPath,
    });
  } catch (e) {
    if (test) throw e;
    fail('Không mở được trình duyệt riêng. Đóng cửa sổ Vũ Đạt đang chạy rồi thử lại.');
  }
  if (test) await ctx.route(/^https?:\/\//, (route) => route.abort());
  const panel = ctx.pages()[0] || (await ctx.newPage());
  let running = false,
    stopping = false,
    active,
    loginPage;
  let switching = false;
  const downloads = test ? dataDir : path.join(require('node:os').homedir(), 'Downloads');
  const vision = createVision();
  let powerStatus = 'off';
  const power = require('./lib/power.cjs').keepAwake((status) => {
    powerStatus = status;
    if (!panel.isClosed() && panel.url() === ui)
      panel.evaluate((s) => window.powerUpdate?.(s), status).catch(() => {});
  });
  const delivery = draftOnly ? null : createDelivery(store, dataDir);
  if (
    !draftOnly &&
    !db.profile &&
    (db.inbox?.enabled || db.jobs?.some((j) => j.mode === 'post' && j.status === 'queued'))
  ) {
    db.paused = true;
    store.save();
  }
  const state = () => ({
    services: services?.view(),
    profile: db.profile || '',
    delivery: delivery?.status(),
    groups: db.groups,
    history: db.history,
    draft: db.draft,
    running: running || !!inbox?.active,
    inbox: inbox?.view(),
    jobs: draftOnly ? [] : db.jobs || [],
    powerStatus,
    draftOnly,
    openGroupPreview: draftOnly,
    background,
    tray,
    calendar: db.calendar || null,
    paused: !!db.paused,
  });
  const syncPower = () =>
    power.sync(
      db.paused
        ? []
        : db.inbox?.enabled
          ? [...db.jobs, { status: 'queued', awake: db.inbox.awake }]
          : db.jobs
    );
  const unavailable = () => running || switching || panel.isClosed() || panel.url() !== ui;
  const defaultPath = path.join(test ? dataDir : __dirname, 'Anh-cho-dang');
  if (!draftOnly)
    try {
      fs.mkdirSync(defaultPath, { recursive: true });
    } catch {}
  const inbox = draftOnly
    ? null
    : createInbox({
        store,
        run: (d) => run(d, 'folder'),
        defaultPath,
        handoff,
        notify,
        busy: unavailable,
        render: (file, topic) => renderFile(panel, ui, file, topic),
        resetStop: () => {
          stopping = false;
        },
        stopRequested: () => stopping || switching || panel.isClosed(),
      });
  // A preview session must not resume, expire or edit the normal app's jobs.
  const planner = draftOnly
    ? null
    : createPlanner({
        store,
        folder: dataDir,
        run: (d) => run(d, 'schedule'),
        handoff,
        busy: () => unavailable() || inbox.active,
        notify,
      });
  function notify(phase, job) {
    if (phase === 'finish' && job.mode === 'post' && job.status === 'stopped' && db.inbox?.enabled)
      inbox.disable('Lượt hẹn riêng cần kiểm tra. Đã tắt tự đăng.');
    if (phase === 'finish' && job.mode === 'post')
      services?.send(
        (job.status === 'done' ? 'Đã xử lý lịch. ' : 'Lịch cần kiểm tra. ') + services.report()
      );
    if (!panel.isClosed()) syncPower();
    report(phase === 'start' ? 'RUNNING' : job.status === 'done' ? 'DONE' : 'CHECK');
    if (!panel.isClosed() && panel.url() === ui)
      panel.evaluate((m) => window.scheduleUpdate?.(m), { phase, job }).catch(() => {});
  }
  const transfer = planner && createTransfer({ store, planner, folder: dataDir, downloads });
  const refresh = () => {
    syncPower();
    if (!panel.isClosed() && panel.url() === ui)
      panel.evaluate(() => window.reloadServices?.()).catch(() => {});
  };
  const services =
    planner &&
    createServices({
      store,
      planner,
      transfer,
      inbox,
      busy: () => unavailable() || inbox.active,
      refresh,
      test,
    });
  function requestExit(next) {
    if (switching) return;
    if (running || inbox?.active) {
      report('BUSY');
      return;
    }
    switching = true;
    if (next) report(next);
    setTimeout(() => ctx.close().catch(() => {}), 180);
  }
  const send = (details) => {
    if (panel.url() === ui && !panel.isClosed())
      panel
        .evaluate((d) => {
          if (window.progress) window.progress(d);
        }, details)
        .catch(() => {});
  };
  const tabIds = new WeakMap();
  function openGroupTabs() {
    const choices = [];
    for (const page of ctx.pages()) {
      if (
        page === panel ||
        page.isClosed() ||
        !page.url().startsWith('https://www.facebook.com/groups/')
      )
        continue;
      let g;
      try {
        g = group(page.url());
      } catch {
        continue;
      }
      if (!tabIds.has(page)) tabIds.set(page, require('node:crypto').randomUUID());
      choices.push({ page, group: g, token: tabIds.get(page) + '/' + g.id });
    }
    return choices;
  }
  async function listTargets() {
    return Promise.all(
      openGroupTabs().map(async ({ page, group: g, token }) => {
        const title = (await page.title().catch(() => ''))
          .replace(/^\(\d+\)\s*/, '')
          .replace(/\s*\| Facebook$/i, '')
          .trim();
        return { ...g, token, name: (!title || title === 'Facebook' ? g.id : title).slice(0, 100) };
      })
    );
  }
  async function run(data, source = 'manual') {
    const { mode } = data;
    if (draftOnly && mode === 'post') fail('Phiên này chỉ cho phép điền nháp.');
    if (!['draft', 'demo', 'post'].includes(mode)) fail('Chưa chọn cách chạy.');
    if (mode === 'post' && data.confirm !== true) fail('Chưa duyệt danh sách đăng.');
    let sourceTab;
    if (draftOnly && mode === 'draft') {
      sourceTab = openGroupTabs().find((t) => t.token === data.tabToken);
      if (!sourceTab) fail('Tab nhóm đã đổi hoặc đóng. Chọn lại nhóm đang mở trước khi điền.');
      if (data.ids?.length !== 1 || data.ids[0] !== sourceTab.group.id)
        fail('Cần chọn đúng một nhóm đang mở.');
      sourceTab.group.name = sourceTab.group.id;
    }
    const post = prepare(data, sourceTab ? [sourceTab.group] : db.groups);
    if (mode === 'post') post.profile = requireProfile(db.profile);
    if (source !== 'manual' && data.folderFile) post.folderFile = data.folderFile;
    if (mode === 'demo') post.targets = [{ id: 'demo', name: 'Nhóm thử trên máy' }];
    if (mode !== 'demo' && !post.targets.length) fail('Chọn ít nhất một nhóm.');
    if (mode === 'draft' && post.targets.length !== 1) fail('Chọn đúng một nhóm để thử điền.');
    const variants = source === 'manual' ? null : data.variants;
    if (mode !== 'demo') for (const g of post.targets) store.check(forGroup(post, variants, g));
    if (mode === 'post' && source !== 'manual')
      post.batchId = source === 'resume' ? db.delivery.id : delivery.begin(data, post);
    running = true;
    stopping = false;
    const stop = () => {
      if (stopping || panel.isClosed() || panel.url() !== ui) fail('Đã dừng theo yêu cầu.');
    };
    let outcome = { kind: 'ok', text: 'Đã xử lý xong.' };
    let completed = 0,
      attempted = false;
    try {
      for (const g of post.targets) {
        stop();
        const targetPost = forGroup(post, variants, g);
        let clicked = false,
          update;
        const event = (step) =>
          send({ step, group: g.name, index: completed + 1, total: post.targets.length });
        try {
          active = sourceTab ? sourceTab.page : await ctx.newPage();
          if (sourceTab) await active.bringToFront();
          const mark = () => {
            if (mode === 'draft' || (draftOnly && mode !== 'demo')) fail('Đã dừng tại bản nháp.');
            update = store.history(
              g,
              targetPost,
              'sending',
              'Đã bắt đầu gửi. Cần kiểm tra nhóm nếu ứng dụng bị đóng đột ngột.',
              mode
            );
            clicked = true;
            attempted = true;
          };
          const result = await operate({
            page: active,
            g,
            mode,
            post: targetPost,
            vision,
            useOpenTab: !!sourceTab,
            demoURL: mode === 'demo' ? demoURL : null,
            stop,
            event,
            mark,
          });
          const [status, note] =
            mode === 'demo'
              ? [
                  'demo',
                  'Đã đọc màn hình, kiểm tra nội dung và ' +
                    post.files.length +
                    ' ảnh trên máy. Không gửi lên Facebook.',
                ]
              : result;
          if (update) update(status, note);
          else store.history(g, targetPost, status, note, mode);
          completed++;
          if (mode === 'draft') {
            outcome.text = note;
            await active.bringToFront().catch(() => {});
          } else {
            if (mode === 'demo') outcome.text = note;
            else
              outcome.text =
                'Đã xử lý ' +
                completed +
                '/' +
                post.targets.length +
                ' nhóm. Xem trạng thái từng bài ở Lịch sử.';
            await active.close().catch(() => {});
          }
        } catch (e) {
          let note = brief(e);
          if (clicked) note = 'Chưa rõ kết quả. Kiểm tra nhóm, không gửi lại tự động. ' + note;
          if (update) update('uncertain', note);
          else store.history(g, targetPost, 'stopped', note, mode);
          outcome = { kind: 'warn', text: 'Dừng tại ' + g.name + '. ' + note };
          if (mode === 'demo' && active) await active.close().catch(() => {});
          break;
        } finally {
          active = null;
        }
      }
    } catch (e) {
      outcome = { kind: 'warn', text: brief(e) };
    } finally {
      try {
        if (post.batchId) delivery.finish();
      } finally {
        running = false;
      }
      if (!panel.isClosed() && (mode !== 'draft' || outcome.kind !== 'ok'))
        await panel.bringToFront().catch(() => {});
    }
    return { ...state(), outcome, attempted };
  }
  async function handle(method, data) {
    if (switching) fail('Đang chuyển chế độ.');
    if (
      draftOnly &&
      [
        'profile',
        'retry',
        'abandon',
        'options',
        'schedule',
        'cancel',
        'calendar',
        'pause',
        'exportMove',
        'importMove',
        'background',
        'inspectJob',
        'inboxSet',
        'inboxPreview',
        'inboxOpen',
        'inboxChoose',
      ].includes(method)
    )
      fail('Phiên này không chạy lịch đăng.');
    if (method === 'openGroupTabs' && draftOnly) return listTargets();
    if (method === 'state') return state();
    if (method === 'stop') {
      stopping = true;
      return true;
    }
    if (method === 'logo') return logo();
    if (running || inbox?.active) fail('Đang chạy, hãy dừng hoặc chờ kết quả.');
    switch (method) {
      case 'options':
        services.configure(data);
        return state();
      case 'profile': {
        const key = requireProfile(data);
        if (
          db.profile &&
          key !== db.profile &&
          (db.inbox?.enabled ||
            db.delivery ||
            db.jobs.some((j) => j.status === 'queued' && j.mode === 'post'))
        )
          fail('Kết thúc lịch cũ và tắt tự đăng trước khi đổi nick.');
        db.profile = key;
        store.save();
        return state();
      }
      case 'retry': {
        if (!data?.confirm) fail('Cần duyệt lại các nhóm còn thiếu.');
        const result = await run(delivery.resume(data.id), 'resume');
        syncPower();
        return result;
      }
      case 'abandon':
        delivery.discard(data);
        return state();
      case 'inboxSet':
        if (data.enabled) {
          requireProfile(db.profile);
          if (db.delivery) fail('Kiểm tra lượt dở trước.');
        }
        inbox.configure(data);
        syncPower();
        return state();
      case 'inboxPreview':
        return inbox.preview(data);
      case 'inboxChoose':
        return test ? defaultPath : chooseFolder();
      case 'inboxOpen':
        return test ? true : openFolder(data);
      case 'background':
        if (!tray || background) fail('Mở VuDat-Lich.exe để chạy nền.');
        requestExit('BACKGROUND');
        return true;
      case 'calendar':
        if (db.inbox?.enabled)
          fail('Tắt tự đăng từ thư mục trước khi đổi giờ, sau đó bật lại để dùng giờ mới.');
        db.calendar = slots.validate(data);
        store.save();
        return state();
      case 'pause':
        if (typeof data !== 'boolean') fail('Trạng thái lịch không hợp lệ.');
        if (!data && db.delivery) fail('Xử lý lượt đăng dở trước khi bật lịch.');
        if (
          !data &&
          (db.inbox?.enabled || db.jobs.some((j) => j.mode === 'post' && j.status === 'queued'))
        )
          requireProfile(db.profile);
        if (!data && db.paused) inbox.resume();
        db.remotePaused = false;
        planner.setPaused(data);
        syncPower();
        return state();
      case 'exportMove': {
        if (db.delivery) fail('Xử lý lượt dở trước khi chuyển máy.');
        db.remotePaused = false;
        const file = transfer.output(data);
        syncPower();
        return { file, state: state() };
      }
      case 'importMove': {
        if (db.delivery) fail('Xử lý lượt dở trước khi chuyển máy.');
        const result = transfer.restore(data);
        syncPower();
        return { ...result, state: state() };
      }
      case 'inspectJob': {
        const job = db.jobs.find((j) => j.id === data && j.status === 'queued');
        if (!job) fail('Bài không còn chờ.');
        return planner.load(job);
      }
      case 'export':
        return exportPhotos(downloads, data);
      case 'schedule':
        if (data.mode === 'post') requireProfile(db.profile);
        planner.schedule(data);
        syncPower();
        return state();
      case 'cancel':
        planner.cancel(data);
        syncPower();
        return state();
      case 'login': {
        if (!loginPage || loginPage.isClosed()) {
          loginPage = await ctx.newPage();
          await loginPage.goto('https://www.facebook.com/', { waitUntil: 'commit', timeout: 20000 });
        }
        await loginPage.bringToFront();
        return true;
      }
      case 'save':
        db.draft = {
          product: data.product,
          tone: data.tone,
          text: String(data.text).slice(0, 5000),
          contact: String(data.contact).slice(0, 80),
          usePhoto: Boolean(data.usePhoto),
        };
        store.save();
        return true;
      case 'add': {
        const input = parseGroups(data);
        for (const g of input) {
          const existing = db.groups.find((t) => t.id === g.id);
          if (!existing) db.groups.push(g);
          else if (g.name !== g.id) existing.name = g.name;
        }
        store.save();
        return state();
      }
      case 'remove':
        if (db.delivery?.groups.some((g) => g.id === data)) fail('Nhóm này đang có lượt đăng dở.');
        if (db.jobs.some((j) => j.status === 'queued' && j.ids.includes(data)))
          fail('Nhóm này đang có lịch. Hủy lịch trước khi bỏ nhóm.');
        if (db.inbox?.ids.includes(data)) {
          if (db.inbox.enabled) fail('Tắt tự đăng từ thư mục trước khi bỏ nhóm này.');
          db.inbox.ids = db.inbox.ids.filter((id) => id !== data);
        }
        db.groups = db.groups.filter((g) => g.id !== data);
        store.save();
        return state();
      case 'resolve': {
        const row = db.history.find(
          (r) => r.id === data.id && r.mode === 'post' && ['uncertain', 'sending'].includes(r.status)
        );
        if (!row) fail('Không có lượt cần xác minh.');
        if (!['cleared', 'posted', 'pending'].includes(data.status)) fail('Chọn lại trạng thái bài.');
        row.status = data.status;
        row.note = 'Kết quả do bạn xác nhận sau khi kiểm tra nhóm.';
        store.save();
        return state();
      }
      case 'models':
        return ai.models();
      case 'rewrite':
        return ai.rewrite(data.model, data.text);
      case 'run':
        return run(data);
      default:
        fail('Lệnh không hợp lệ.');
    }
  }
  await panel.exposeBinding('desktop', async ({ page, frame }, method, data) => {
    if (page !== panel || frame !== panel.mainFrame() || frame.url() !== ui)
      return { error: 'Sai trang.' };
    try {
      return { value: await handle(method, data) };
    } catch (e) {
      return { error: brief(e) };
    }
  });
  panel.on('close', () => {
    stopping = true;
    ctx.close().catch(() => {});
  });
  panel.on('framenavigated', (frame) => {
    if (frame === panel.mainFrame() && frame.url() !== ui) {
      stopping = true;
      panel.close().catch(() => {});
    }
  });
  await panel.goto(ui);
  if (draftOnly && !test)
    handle('login').catch(() => {
      if (!panel.isClosed()) panel.bringToFront().catch(() => {});
    });
  if (!draftOnly) syncPower();
  const clock = draftOnly
    ? null
    : setInterval(
        () =>
          planner
            .tick()
            .then(() => inbox.tick())
            .catch((e) => console.error(brief(e))),
        1000
      );
  clock?.unref();
  const serviceTimer = draftOnly || test ? null : setInterval(() => services.tick(), 15000);
  serviceTimer?.unref();
  const cleanup = () => {
    clearInterval(serviceTimer);
    clearInterval(clock);
    power.stop();
    vision.close().catch(() => {});
  };
  ctx.once('close', cleanup);
  return { ctx, panel, store, planner, inbox, requestExit };
}
module.exports = { launch };
if (require.main === module) {
  const tray = process.argv.includes('--tray'),
    background = tray && process.argv.includes('--background');
  const report = (s) => {
    if (tray) process.stdout.write('VD:' + s + '\n');
  };
  launch({
    draftOnly: process.argv.includes('--draft-only'),
    background,
    tray,
    handoff: tray && process.argv.includes('--switch'),
    report,
  })
    .then(({ ctx, requestExit }) => {
      if (!tray) return;
      const input = require('node:readline').createInterface({ input: process.stdin });
      input.on('line', (value) => {
        if (value === 'OPEN' && background) requestExit('OPEN');
        if (value === 'EXIT') requestExit();
      });
      ctx.once('close', () => {
        input.close();
        process.stdin.pause();
      });
      report(background ? 'HIDDEN' : 'READY');
    })
    .catch((e) => {
      console.error(brief(e));
      process.exitCode = 1;
    });
}
