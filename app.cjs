'use strict';
const fs = require('node:fs');
const path = require('node:path');
const localFolder=path.join(process.env.LOCALAPPDATA || require('node:os').homedir(),'VuDatAgent');
const managed=process.argv.includes('--managed') && !!process.send;
// Keep the supervisor small. Only the worker needs Playwright and the AI libraries.
if (require.main===module && !managed &&
    ['--daemon','--stop-daemon','--tray'].some(flag=>process.argv.includes(flag))) {
  require('./lib/supervisor.cjs').boot(localFolder).catch(e=>{
    console.error(e.message);
    process.exitCode=1;
  });
  return;
}
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const {
  browserGroup, openStore, parseGroups, removeGroup, prepare, fail, logo, exportPhotos, validatePhotos, hash,
} = require('./lib/store.cjs');
const { createPlanner } = require('./lib/planner.cjs');
const { createVision } = require('./lib/vision.cjs');
const { operate } = require('./lib/browser.cjs');
const { sendWithRecovery } = require('./lib/post-recovery.cjs');
const { forGroup, localCopy } = require('./lib/copy.cjs');
const { requireProfile } = require('./lib/guard.cjs');
const { personalDestination } = require('./lib/profile.cjs');
const { createDelivery } = require('./lib/delivery.cjs');
const { createServices, vault } = require('./lib/services.cjs');
const { createHealth, sessionProblem, probeLogin } = require('./lib/runtime-health.cjs');
const { EventEmitter } = require('node:events');
const { createDirectory, readJoined } = require('./lib/group-directory.cjs');
const { createGemini } = require('./lib/gemini.cjs');
const ai = require('./lib/ai.cjs');
const slots = require('./ui/slots.js');
const { createTransfer } = require('./lib/transfer.cjs');
const { createInbox } = require('./lib/inbox.cjs');
const { createFolderDraft } = require('./lib/folder-draft.cjs');
const { renderFile } = require('./lib/recognize.cjs');
const { shortcuts, groupInfo, fromProfile, planGroups } = require('./lib/group-once.cjs');
const { chooseFolder, openFolder } = require('./lib/choose-folder.cjs');
const demoURL = pathToFileURL(path.join(__dirname, 'ui', 'demo.html')).href;
// Some group composers treat WebP as unsupported video. Convert a copy in our
// local panel, before entering Facebook. Artwork and the saved draft stay intact.
async function prepareUploads(panel, files, ui) {
  const uploads = [];
  for (const file of files) {
    if (file.mimeType !== 'image/webp') {
      uploads.push(file);
      continue;
    }
    if (panel.url() !== ui) fail('Hãy mở lại cửa sổ Vũ Đạt trước khi chuẩn bị ảnh.');
    const jpeg = await panel.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const file = new Blob([bytes], { type: 'image/webp' });
      const result = await branding.render({ file, already: false }, { enabled: false });
      return result.url;
    }, file.buffer.toString('base64'));
    const [copy] = validatePhotos([jpeg]);
    if (copy.mimeType !== 'image/jpeg') fail('Chưa chuyển được ảnh WebP sang JPEG.');
    uploads.push({ ...copy, name: file.name.replace(/\.webp$/i, '.jpg') });
  }
  return uploads;
}
function brief(e) {
  if (e.name === 'TimeoutError') return 'Trình duyệt phản hồi quá lâu.';
  if (/closed|destroyed|navigation|net::ERR_|page\.|locator\./i.test(e.message))
    return 'Trang đã đóng, đổi giao diện hoặc mất kết nối. Kiểm tra tab đang mở.';
  return e.message.slice(0, 270);
}
async function launch({
  dataDir = localFolder,
  test = false,
  geminiRequest,
  draftOnly = false,
  openTelegram = false,
  folderDraft = null,
  profileOnce = null,
  inspectGroup = null,
  groupOnce = null,
  scheduleGroup = null,
  background = false,
  lowMemory = background && !test,
  tray = false,
  handoff = false,
  report = () => {},
} = {}) {
  if (folderDraft) {
    if (tray || background) fail('Cần mở cửa sổ để xem bản nháp.');
    draftOnly = true;
  }
  const lazy = background && lowMemory;
  const ui = pathToFileURL(path.join(__dirname, 'ui', lazy ? 'worker.html' : folderDraft ? 'folder-draft.html' : 'index.html')).href;
  const store = openStore(dataDir);
  const { db } = store;
  if (scheduleGroup && (!groupOnce || !scheduleGroup.confirm ||
      !Number.isSafeInteger(scheduleGroup.at) || scheduleGroup.at <= Date.now()))
    fail('Cần xác nhận lịch một lần và chọn thời điểm trong tương lai.');
  if (inspectGroup && (profileOnce || groupOnce || draftOnly || tray || background))
    fail('Tra cứu nhóm cần chạy riêng.');
  if (groupOnce && (draftOnly || tray || background || profileOnce || !db.profile ||
      groupOnce.profile !== db.profile || !groupOnce.url || !groupOnce.name || !groupOnce.source ||
      ![groupOnce.text,groupOnce.photo,groupOnce.rendered].every(v => /^[a-f0-9]{64}$/.test(v)) ||
      db.inbox?.enabled || db.paused || db.delivery ||
      db.jobs?.some(j => ['queued', 'working'].includes(j.status))))
    fail('Chưa đủ thông tin cho một lượt đăng nhóm hoặc đang có lịch khác.');
  if (profileOnce && (draftOnly || tray || background || !db.profile ||
      profileOnce.profile !== db.profile || !/^[a-f0-9]{64}$/.test(profileOnce.photo) ||
      !/^[a-f0-9]{64}$/.test(profileOnce.text) || !profileOnce.audience ||
      db.inbox?.enabled || db.paused || db.delivery ||
      db.jobs?.some(j => ['queued','working'].includes(j.status))))
    fail('Không đủ điều kiện cho lượt cá nhân. Kiểm tra nick, ảnh, nội dung, đối tượng xem và lịch.');
  const noWindow = test || background || !!inspectGroup?.sync;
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
  let ctx, panel, opening, closing, leases=0, lastUse=0, lastCrash=0, lastProgress=0;
  const lifetime = new EventEmitter();
  async function openBrowser() {
    const instance=await chromium.launchPersistentContext(path.join(dataDir,'TrinhDuyet'), {
      ...options, executablePath:browserPath,
    }).catch(e=>{
      if (test) throw e;
      fail('Không mở được trình duyệt riêng. Đóng cửa sổ Vũ Đạt đang chạy rồi thử lại.');
    });
    try {
      if (test) await instance.route(/^https?:\/\//, route=>route.abort());
      const page=instance.pages()[0] || await instance.newPage();
      if (lazy) {
        // The image renderer has no desktop commands and never loads the editor or its draft.
        await page.exposeBinding('call', ({frame},method)=>{
          if (frame!==page.mainFrame() || frame.url()!==ui || method!=='logo') fail('Sai trang.');
          return logo();
        });
        await page.goto(ui);
        page.once('crash',()=>instance.close().catch(()=>{}));
        page.once('close',()=>instance.close().catch(()=>{}));
        instance.once('close',()=>{
          if (ctx!==instance) return;
          ctx=panel=null;
          if (!switching) browserFault();
        });
      }
      ctx=instance;
      panel=page;
    } catch (e) {
      await instance.close().catch(()=>{});
      throw e;
    }
  }
  if (!lazy) await openBrowser();
  if (inspectGroup) {
    try {
      if (inspectGroup.sync) {
        const directory = createDirectory({store,scan:profile=>readJoined(panel,profile)});
        const {count,total,partial,groups} = await directory.sync();
        report(JSON.stringify({count,total,partial,matched:groups.length}));
      } else if (inspectGroup.joined) {
        report(JSON.stringify(await require('./lib/joined-groups.cjs').joinedGroups(panel, db.history)));
      } else if (inspectGroup.url) {
        const g = browserGroup(inspectGroup.url);
        await panel.goto(g.url, { waitUntil: 'domcontentloaded', timeout: 35000 });
        await require('./lib/browser.cjs').checkPage(panel, g);
        await panel.getByRole('button', { name: /^(Đã tham gia|Joined)/i }).first()
          .waitFor({ state: 'visible', timeout: 11000 }).catch(() => {});
        const info = await groupInfo(panel, g);
        report(JSON.stringify(info));
        if (inspectGroup.rules && info.joined) {
          report(JSON.stringify(await require('./lib/joined-groups.cjs').salesRules(panel, g)));
        }
        if (inspectGroup.post && info.joined) {
          const receipt = require('./lib/group-receipt.cjs');
          const results = await receipt.inspectPost(panel, db, inspectGroup.post, g);
          report(JSON.stringify(results));
          if (inspectGroup.resolve) {
            const note = receipt.resolveReceipt(store, g, inspectGroup.post, results);
            createDelivery(store, dataDir);
            report(note);
            if (!test && db.options?.telegram) {
              const svc = createServices({ store, test, busy: () => true, refresh() {} });
              if (await svc.send('Vũ Đạt • ' + info.name + '\n' + note))
                report('Telegram đã nhận kết quả xác minh.');
            }
          }
        }
      } else report(JSON.stringify(await shortcuts(panel, inspectGroup.find)));
    } finally { await ctx.close(); }
    return { ctx };
  }
  let preparing = false, running = false,
    stopping = false,
    loginPage;
  let switching = false;
  let groupReview = null;
  const downloads = test ? dataDir : path.join(require('node:os').homedir(), 'Downloads');
  let vision = createVision();
  function browserFault() {
    if (Date.now()-lastCrash<15*60000 || db.options?.alerts===false) return;
    lastCrash=Date.now();
    services?.send('⚠️ Trình duyệt riêng Vũ Đạt bị lỗi. Bot vẫn chạy và sẽ mở lại trình duyệt khi cần. Kiểm tra lịch nếu đang gửi dở.');
  }
  // Keep a lease for the whole operation, including navigation and OCR. A
  // concurrent Telegram preview can share startup but cannot close an active tab.
  async function useBrowser(fn) {
    if (!lazy) return fn();
    if (leases===0) lastProgress=Date.now();
    leases++;
    try {
      if (closing) await closing;
      if (switching) fail('Đang chuyển chế độ.');
      if (!ctx || !panel || panel.isClosed()) {
        opening ??= openBrowser().finally(()=>{opening=null;});
        try { await opening; } catch (e) { browserFault(); throw e; }
      }
      return await fn();
    } finally { leases--; lastUse=Date.now(); }
  }
  async function releaseBrowser() {
    if (closing) return closing;
    const current=ctx, oldVision=vision;
    ctx=panel=null;
    vision=createVision();
    closing=Promise.all([current?.close(),oldVision.close()]).finally(()=>{closing=null;});
    return closing;
  }
  async function idle(now=Date.now()) {
    const timeout=db.options?.idleSeconds ?? 60;
    if (!lazy || !timeout || !lastUse || leases || running || switching || inbox.active ||
        closing || now-lastUse<timeout*1000) return;
    lastUse=0;
    await releaseBrowser();
  }
  let powerStatus = 'off';
  const power = require('./lib/power.cjs').keepAwake((status) => {
    powerStatus = status;
    if (!lazy && !panel.isClosed() && panel.url() === ui)
      panel.evaluate((s) => window.powerUpdate?.(s), status).catch(() => {});
  });
  const delivery = draftOnly ? null : createDelivery(store, dataDir);
  const writer = createGemini({store, vault, request:test ? geminiRequest || (async () => { throw Error('offline'); }) : fetch});
  if (
    !draftOnly &&
    !db.profile &&
    (db.inbox?.enabled || db.jobs?.some((j) => j.mode === 'post' && j.status === 'queued'))
  ) {
    db.paused = true;
    store.save();
  }
  const state = () => ({
    gemini: writer.view(),
    openGemini: !test && !draftOnly && !background && !handoff && process.env.VUDAT_OPEN_GEMINI === '1',
    services: services?.view(),
    openTelegram: openTelegram && !draftOnly && !background,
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
  const unavailable = () => preparing || running || switching || (!lazy && (panel.isClosed() || panel.url() !== ui));
  const defaultPath = folderDraft && db.inbox?.enabled && db.inbox.path ||
    path.join(test ? dataDir : __dirname, 'Anh-cho-dang');
  if (!draftOnly || folderDraft)
    try {
      fs.mkdirSync(defaultPath, { recursive: true });
    } catch {}
  const inbox = draftOnly
    ? null
    : createInbox({
        store,
        writer,
        run: (d) => run(d, 'folder'),
        defaultPath,
        handoff,
        notify,
        busy: unavailable,
        render: (file, topic, view) => useBrowser(()=>renderFile(panel, ui, file, topic, view)),
        resetStop: () => {
          stopping = false;
        },
        stopRequested: () => stopping || switching || (!lazy && panel.isClosed()),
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
      services?.notifyPost(
          (job.status === 'done' ? 'Đã xử lý lịch. ' : 'Lịch cần kiểm tra. ') +
          (job.groups?.length === 1 ? job.groups[0] + ' · ' : '') +
          (job.note || job.name || '') + '\n' + services.report(), true
      );
    if (lazy || !panel.isClosed()) syncPower();
    report(phase === 'start' ? 'RUNNING' : job.status === 'done' ? 'DONE' : 'CHECK');
    if (!lazy && !panel.isClosed() && panel.url() === ui)
      panel.evaluate((m) => window.scheduleUpdate?.(m), { phase, job }).catch(() => {});
  }
  const transfer = planner && createTransfer({ store, planner, folder: dataDir, downloads });
  const refresh = () => {
    if (folderDraft) return;
    syncPower();
    if (!lazy && !panel.isClosed() && panel.url() === ui)
      panel.evaluate(() => window.reloadServices?.()).catch(() => {});
  };
  const directory = planner && createDirectory({
    store,
    busy:()=>unavailable() || inbox.active || !!db.delivery ||
      db.jobs.some(j=>j.status==='queued' && j.at>Date.now() && j.at-Date.now()<90000),
    scan:profile=>useBrowser(async ()=>{
      const page = await ctx.newPage();
      try {
        const list=await readJoined(page,profile);
        if (db.profile===profile) health.session('ok');
        return list;
      } catch(e) {
        if (db.profile===profile) health.session(await sessionProblem(page));
        throw e;
      }
      finally { await page.close().catch(()=>{}); }
    }),
  });
  const services =
    (planner || folderDraft) &&
    createServices({
      store,
      folder:dataDir,
      albumVision:!folderDraft && require('./lib/album-vision.cjs').createAlbumVision(fn=>
        useBrowser(()=>{
          if(panel.url()!==ui) fail('Cần mở đúng cửa sổ xử lý ảnh.');
          return fn(panel);
        })),
      runtime:()=>background ? 'Chạy nền · Trình duyệt '+(ctx?'đang mở':'đang nghỉ') : 'Bảng điều khiển đang mở',
      defaultPath,
      preview: !!folderDraft,
      directory,
      planner,
      delivery,
      transfer,
      inbox,
      busy: () => unavailable() || !!inbox?.active,
      refresh,
      test,
    });
  const health=createHealth({store,send:text=>services?.send(text)});
  const review=lazy && !draftOnly && require('./lib/post-review.cjs').createPostReview({
    store, delivery, notify: (...args)=>services.notifyPost(...args),
    inspect:(target,row)=>useBrowser(async()=>{
      const tab=await ctx.newPage();
      let phase='xác minh người đăng';
      try {
        const {checkPage,verifiedOwner}=require('./lib/browser.cjs');
        await verifiedOwner(tab,db.profile);
        phase='xác minh nhóm';
        await tab.goto(target.url,{waitUntil:'domcontentloaded',timeout:30000});
        await checkPage(tab,target);
        const joined=/^(Đã tham gia|Joined)/i;
        await tab.getByRole('button',{name:joined}).or(tab.getByText(joined))
          .filter({visible:true}).first().waitFor({state:'visible',timeout:12000}).catch(()=>{});
        await checkPage(tab,target);
        await require('./lib/group-once.cjs').checkGroup(tab,target);
        phase='tìm bài và dấu hiệu duyệt';
        return await require('./lib/group-receipt.cjs').inspectPost(tab,db,row.id,target,{checkPending:true});
      } catch(e) {
        e.reviewPhase=phase;
        health.session(await sessionProblem(tab));
        throw e;
      } finally { await tab.close().catch(()=>{}); }
    }),
  });
  let probing=false;
  async function monitor() {
    if (switching || probing || !services || draftOnly || !services.connection().enabled) return;
    probing=true;
    try {
      await health.flush();
      if (review && db.delivery && !unavailable() && !inbox.active && !leases &&
          await review.check()) {
        health.checked();
        refresh();
        return;
      }
      if (!health.due() || unavailable() || inbox.active || leases || db.delivery ||
          db.jobs.some(j=>j.status==='queued' && j.at-Date.now()<120000 && j.at>=Date.now())) return;
      const profile=db.profile;
      health.checked();
      await useBrowser(async ()=>{
        const page=await ctx.newPage();
        try {
          const status=await probeLogin(page,profile);
          if (profile===db.profile) health.session(status);
        } finally { await page.close().catch(()=>{}); }
      });
      await health.flush();
    } finally { probing=false; }
  }
  function requestExit(next) {
    if (switching) return;
    if (running || inbox?.active || leases || services?.hung() || services?.processing()) {
      report('BUSY');
      return;
    }
    switching = true;
    if (next) report(next);
    setTimeout(() => {
      if (lazy) releaseBrowser().catch(()=>{}).finally(cleanup);
      else ctx.close().catch(()=>{});
    }, 180);
  }
  const send = (details) => {
    lastProgress=Date.now();
    if (profileOnce || groupOnce || scheduleGroup) report(details.step);
    if (!lazy && panel.url() === ui && !panel.isClosed())
      panel
        .evaluate((d) => {
          if (window.progress) window.progress(d);
        }, details)
        .catch(() => {});
  };
  const previewTimer = folderDraft && createFolderDraft({
    db,
    dir: defaultPath,
    render: (file, topic) => renderFile(panel, ui, file, topic),
    fill: (post, target) => run(post, 'folderDraft', target),
    stopped: () => stopping || switching || panel.isClosed() || panel.url() !== ui,
    report: (job) => {
      const { photo, text, ...summary } = job;
      report(JSON.stringify(summary));
      if (['draft', 'cancelled', 'stopped'].includes(job.status))
        services?.send('Hẹn nháp · ' + (job.topic || job.target.name) + '\n' + job.step);
      if (!panel.isClosed() && panel.url() === ui)
        panel.evaluate((data) => window.showDraft?.(data), job).catch(() => {});
    },
  });
  const tabIds = new WeakMap();
  function openGroupTabs() {
    const choices = [];
    for (const page of ctx.pages()) {
      if (page === panel || page.isClosed()) continue;
      let g;
      try {
        g = browserGroup(page.url());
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
  async function run(...args) {
    if (!lazy) return perform(...args);
    preparing=true;
    try { return await useBrowser(()=>perform(...args)); }
    finally { preparing=false; }
  }
  async function perform(data, source = 'manual', folderTarget, onceKey) {
    const { mode } = data;
    const toGroup = source === 'groupOnce';
    const scheduledGroup = source === 'schedule' && !!data.approvedGroup;
    const once = source === 'profileOnce' || toGroup;
    if (source === 'profileOnce' && (!onceKey || mode !== 'post' || folderTarget?.kind !== 'profile' ||
        data.ids?.length !== 1 || data.ids[0] !== folderTarget.id))
      fail('Chỉ được gửi một bài lên trang cá nhân đã lưu.');
    if (toGroup && (!groupOnce || mode !== 'post' || !folderTarget || folderTarget.kind === 'profile' ||
        browserGroup(groupOnce.url).id !== folderTarget.id || data.ids?.length !== 1 ||
        data.ids[0] !== folderTarget.id || db.profile !== groupOnce.profile || data.variants))
      fail('Chỉ được dùng lại bài đã chọn cho đúng một nhóm.');
    if (draftOnly && mode === 'post') fail('Phiên này chỉ cho phép điền nháp.');
    if (!['draft', 'demo', 'post'].includes(mode)) fail('Chưa chọn cách chạy.');
    if (mode === 'post' && data.confirm !== true) fail('Chưa duyệt danh sách đăng.');
    let sourceTab;
    if (previewTimer) {
      if (mode !== 'draft' || source !== 'folderDraft' || !folderTarget ||
          folderTarget !== previewTimer.state().target || previewTimer.state().status !== 'working' ||
          data.ids?.length !== 1 || data.ids[0] !== folderTarget.id)
        fail('Chỉ được điền nháp một lần vào đúng nhóm đã hẹn.');
    } else if (draftOnly && mode === 'draft') {
      sourceTab = openGroupTabs().find((t) => t.token === data.tabToken);
      if (!sourceTab) fail('Tab nhóm đã đổi hoặc đóng. Chọn lại nhóm đang mở trước khi điền.');
      if (data.ids?.length !== 1 || data.ids[0] !== sourceTab.group.id)
        fail('Cần chọn đúng một nhóm đang mở.');
      sourceTab.group.name = sourceTab.group.id;
    }
    const selected = folderTarget || sourceTab?.group;
    const post = prepare(data, selected ? [selected] : db.groups);
    if (mode === 'post' || post.targets.some((g) => g.kind === 'profile')) {
      post.profile = requireProfile(db.profile);
      if (post.targets.some((g) => g.kind === 'profile' && personalDestination(post.profile).id !== g.id))
        fail('Trang cá nhân không còn khớp tài khoản đã lưu. Hãy chọn lại nơi đăng.');
    }
    if (source !== 'manual' && data.folderFile) {
      post.folderFile = data.folderFile;
      post.photoKey = data.mobile?.photo || (source === 'folder' ? db.inbox?.inFlight :
        source === 'profileOnce' ? onceKey : toGroup ? groupOnce?.photo : undefined);
    }
    if (mode === 'demo') post.targets = [{ id: 'demo', name: 'Nhóm thử trên máy' }];
    if (mode !== 'demo' && !post.targets.length) fail('Chọn ít nhất một nhóm.');
    if (mode === 'draft' && post.targets.length !== 1) fail('Chọn đúng một nhóm để thử điền.');
    const variants = source === 'manual' ? null : data.variants;
    if (mode !== 'demo') for (const g of post.targets) store.check(forGroup(post, variants, g));
    if (mode === 'post' && source !== 'manual' && !once)
      post.batchId = source === 'resume' ? db.delivery.id : delivery.begin(data, post);
    running = true;
    stopping = false;
    const stop = () => {
      if (stopping || !panel || panel.isClosed() || panel.url() !== ui) fail('Đã dừng theo yêu cầu.');
    };
    let outcome = { kind: 'ok', text: 'Đã xử lý xong.' };
    let completed = 0, attempted = false, pending = 0;
    const errors = [];
    const summary = () => 'Đã đăng ' + (completed-pending) + ' · Chờ duyệt ' + pending +
      ' · Cần kiểm tra ' + errors.length + ' · Chưa chạy ' + (post.targets.length-completed-errors.length);
    try {
      post.files = await prepareUploads(panel, post.files, ui);
      for (const [index, g] of post.targets.entries()) {
        stop();
        const targetPost = forGroup(post, variants, g);
        const recoverable = !!post.batchId && !scheduledGroup && g.kind !== 'profile';
        let clicked = false, update, active, retried = false, phase = 'Mở tab';
        const event = step => {
          phase = step;
          send({ step, group: g.name, index: index + 1, total: post.targets.length });
        };
        const notifyGroup = text => {
          if (post.batchId) services?.notifyPost((index+1) + '/' + post.targets.length +
            ' · ' + g.name + '\n' + text);
        };
        const action = async guard => {
          const check = () => { guard(); stop(); };
          check();
          const page = sourceTab ? sourceTab.page : await ctx.newPage();
          check();
          active = page;
          if (sourceTab) await page.bringToFront();
          const mark = () => {
            check();
            if (mode === 'draft' || (draftOnly && mode !== 'demo')) fail('Đã dừng tại bản nháp.');
            if (source === 'profileOnce') inbox.reservePhoto(onceKey);
            if ((source === 'schedule' || source === 'resume') && data.mobile &&
                !db.inbox?.used?.includes(data.mobile.photo)) inbox.reservePhoto(data.mobile.photo);
            update = store.history(
              g,
              targetPost,
              'sending',
              'Đã bắt đầu gửi. Kiểm tra nơi đăng nếu ứng dụng bị đóng đột ngột.',
              mode
            );
            clicked = true;
            attempted = true;
          };
          return operate({
            page,
            g,
            mode,
            post: targetPost,
            requireAudience: source === 'profileOnce',
            expectedAudience: source === 'profileOnce' ? profileOnce?.audience : null,
            verifyGroup: toGroup || scheduledGroup || (!!data.mobile && g.kind !== 'profile'),
            verifyReceipt: async () => {
              check();
              const row = db.history[0];
              if (!clicked || row?.status !== 'sending' || row.groupId !== g.id ||
                  row.key !== targetPost.key || !row.caption) return '';
              const { inspectPost, confirmedLink } = require('./lib/group-receipt.cjs');
              const tab = await ctx.newPage();
              try {
                await tab.goto(g.url, { waitUntil: 'domcontentloaded', timeout: 24000 });
                await require('./lib/browser.cjs').checkPage(tab, g);
                check();
                const results = await inspectPost(tab, db, row.id, g);
                return confirmedLink(results, g);
              } finally {
                await tab.close().catch(() => {});
              }
            },
            vision,
            useOpenTab: !!sourceTab,
            demoURL: mode === 'demo' ? demoURL : null,
            stop: check,
            event: step => { guard(); event(step); },
            mark,
          });
        };
        const session = async () => {
          const issue = await sessionProblem(active);
          health.session(issue);
          return issue;
        };
        const reset = async fault => {
          if (fault && lazy && leases === 1) {
            // Only the background worker's own persistent context can be recycled.
            await releaseBrowser();
            active = null;
            if (!stopping && !switching) await useBrowser(() => {});
          } else {
            await active?.close().catch(() => {});
            active = null;
          }
        };
        try {
          const result = recoverable ? await sendWithRecovery({
            action, marked: () => clicked, stopped: () => stopping || switching,
            session, reset, retry: error => {
              retried = true;
              notifyGroup('🔄 Chưa bấm Đăng · ' + phase + '\n' + brief(error) + ' Thử lại một lần.');
              event('Đang mở lại trình duyệt để thử lần 2');
            },
          }) : await action(() => {});
          const [status, note] =
            mode === 'demo'
              ? [
                  'demo',
                  'Đã đọc màn hình, kiểm tra nội dung và ' +
                    post.files.length +
                    ' ảnh trên máy. Không gửi lên Facebook.',
                ]
              : result;
          const receipt = (retried ? 'Lần 2 · ' : '') + note;
          if (update) update(status, receipt);
          else store.history(g, targetPost, status, receipt, mode);
          if (status === 'pending') pending++;
          completed++;
          notifyGroup((status === 'pending' ? '🕓 Chờ duyệt' : '✅ Đã đăng') + '\n' + receipt);
          if (mode === 'draft' || once || scheduledGroup) {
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
          if (mode==='post' && !recoverable) await session();
          let note = (retried ? 'Lần 2 · ' : '') + (recoverable ? phase + ' · ' : '') + brief(e);
          if (clicked) note = 'Chưa rõ kết quả. Kiểm tra nơi đăng, không gửi lại tự động. ' + note;
          if (update) update('uncertain', note);
          else store.history(g, targetPost, 'stopped', note, mode);
          outcome = { kind: 'warn', text: 'Dừng tại ' + g.name + '. ' + note };
          errors.push(outcome.text);
          notifyGroup((clicked ? '🔎 Chưa rõ kết quả' : '⏹ Chưa gửi') + '\n' + note);
          if (recoverable && e.groupOnly && !stopping && !switching) {
            await active?.close().catch(() => {});
            continue;
          }
          if (mode === 'demo' && active) await active.close().catch(() => {});
          break;
        } finally {
          if (lazy && active && !active.isClosed()) await active.close().catch(()=>{});
          active = null;
        }
      }
      if (post.batchId && !scheduledGroup) outcome = {
        kind: errors.length ? 'warn' : 'ok',
        text: summary() + (errors.length ? '\n' + errors[0] : ''),
      };
    } catch (e) {
      outcome = { kind: 'warn', text: brief(e) };
    } finally {
      try {
        if (post.batchId) delivery.finish();
      } finally {
        running = false;
      }
      if (!lazy && !once && !panel.isClosed() && (mode !== 'draft' || outcome.kind !== 'ok'))
        await panel.bringToFront().catch(() => {});
    }
    return { ...state(), outcome, attempted };
  }
  async function handle(method, data) {
    if (switching) fail('Đang chuyển chế độ.');
    if (previewTimer) {
      if (method === 'draftState') return previewTimer.state();
      if (method === 'draftAt') return previewTimer.schedule(data);
      if (method === 'logo') return logo();
      if (method === 'openFolder') return test ? defaultPath : openFolder(defaultPath);
      if (method === 'stop') {
        stopping = true;
        return previewTimer.cancel();
      }
      fail('Phiên hẹn nháp chỉ cho phép tạo một bản nháp từ thư mục.');
    }
    if (
      draftOnly &&
      [
        'profile',
        'addProfile',
        'beginPair',
        'finishPair',
        'retry',
        'abandon',
        'options',
        'schedule',
        'cancel',
        'calendar',
        'pause',
        'exportMove',
        'exportTask',
        'importMove',
        'background',
        'inspectJob',
        'inboxSet',
        'inboxPreview',
        'profileOnce',
        'inboxOpen',
        'inboxChoose',
      ].includes(method)
    )
      fail('Phiên này không chạy lịch đăng.');
    if (method === 'openGroupTabs' && draftOnly) return listTargets();
    if (method === 'telegramHealth' && services) return services.connection();
    if (method === 'state') return state();
    if (method === 'stop') {
      stopping = true;
      return true;
    }
    if (method === 'logo') return logo();
    if (running || inbox?.active) fail('Đang chạy, hãy dừng hoặc chờ kết quả.');
    if (method === 'cancelGroupReview') {
      if (groupReview && groupReview.ticket === data?.ticket) {
        groupReview = null;
        groupOnce = null;
        report('Đã hủy bản xem trước nhóm. Chưa gửi.');
      }
      return true;
    }
    if (method === 'approveGroupReview') {
      const review = groupReview;
      groupReview = null;
      if (!review || !groupOnce || review.ticket !== data?.ticket || data.confirm !== true ||
          Date.now() - review.created > 15 * 60 * 1000 ||
          db.profile !== groupOnce.profile || db.inbox?.enabled || db.paused || db.delivery ||
          db.jobs?.some(j => ['queued', 'working'].includes(j.status)) ||
          !await panel.evaluate(() => navigator.userActivation.isActive))
        fail('Chưa duyệt bài hoặc bản xem trước đã hết hạn. Chưa gửi.');
      const { post, target } = review;
      const result = await run(post, 'groupOnce', target);
      groupOnce = null;
      report(JSON.stringify({ attempted: result.attempted, ...result.outcome }));
      if (result.attempted) {
        const sent = await services.send('Vũ Đạt • ' + target.name + '\n' +
          result.history[0].product + ' · ' + result.outcome.text + '\n' + target.url);
        if (sent) report('Telegram đã nhận thông báo kết quả.');
      }
      return result;
    }
    switch (method) {
      case 'beginPair':
        return services.beginPair(data);
      case 'finishPair':
        return services.finishPair(data);
      case 'options':
        services.configure(data);
        return state();
      case 'exportTask':
        return require('./lib/vps-task.cjs').exportTask(downloads);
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
        if (key !== db.profile) {
          db.groups = db.groups.filter((g) => g.kind !== 'profile');
          if (db.inbox?.ids) db.inbox.ids = db.inbox.ids.filter((id) => !id.startsWith('profile:'));
        }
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
      case 'profileOnce': {
        const { post, target, key } = inbox.takeProfilePreview(data);
        const result = await run(post, 'profileOnce', target, key);
        if (result.attempted) {
          const sent = await services.send('Vũ Đạt • Trang cá nhân · ' + result.history[0].product +
            '\n' + result.outcome.text);
          if (profileOnce && sent) report('Telegram đã nhận thông báo kết quả.');
        }
        return result;
      }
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
      case 'addProfile': {
        const target = personalDestination(db.profile);
        if (!db.groups.some((g) => g.id === target.id)) db.groups.unshift(target);
        store.save();
        return state();
      }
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
        removeGroup(db,data);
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
      case 'geminiConfig':
        if (draftOnly) fail('Mở bảng điều khiển chính để cấu hình Gemini.');
        return writer.configure(data);
      case 'geminiSample': {
        if (draftOnly) fail('Hãy mở bảng điều khiển chính.');
        const args = {
          topic:data.topic, tone:data.tone, contact:String(data.contact || '').slice(0,35),
          ids:[], key:'00000000', skipped:Array.isArray(data.skipped) ? data.skipped.slice(-16) : [],
        };
        const result = await writer.pick(args);
        if (!result.text && writer.view().configured) {
          result.text = localCopy({...args,history:db.history,jobs:db.jobs || []});
          result.note += ' Dùng bài trên máy.';
        }
        return { ...result, status:writer.view() };
      }
      case 'rewrite':
        return ai.rewrite(data.model, data.text);
      case 'run':
        return run(data);
      default:
        fail('Lệnh không hợp lệ.');
    }
  }
  async function openEditor() {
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
    previewTimer?.cancel();
    ctx.close().catch(() => {});
  });
  panel.on('framenavigated', (frame) => {
    if (frame === panel.mainFrame() && frame.url() !== ui) {
      stopping = true;
      panel.close().catch(() => {});
    }
  });
  await panel.goto(ui);
  }
  if (!lazy) await openEditor();
  // A local review never submits. An explicit timed request uses the regular
  // planner and its persisted duplicate, cancellation and missed-time checks.
  if (groupOnce) {
    try {
      await panel.waitForSelector('.product', { state: 'attached' });
      const { post, target } = await fromProfile({
        db, options: groupOnce, dir: defaultPath,
        render: (file, topic) => renderFile(panel, ui, file, topic),
      });
      store.check(prepare(post, [target]));
      if (scheduleGroup) {
        const batch = planGroups({ db, planner, post, target, schedule: scheduleGroup, save: store.save });
        for (const job of batch)
          report(JSON.stringify({ group: job.groups[0], at: job.at, status: job.status }));
        groupOnce = null;
        await panel.evaluate(async () => {
          state = await call('state');
          destinations();
          show('plans');
        }).catch(() => {});
      } else {
        const ticket = require('node:crypto').randomUUID();
        groupReview = { post, target, ticket, created: Date.now() };
        await panel.evaluate(review => window.showGroupReview(review), {
          ticket, target, text: post.text, image: post.extra[0], profile: db.profile,
        });
        report('Đã khớp chữ và ảnh có logo. Chờ duyệt trên máy · ' + target.name);
      }
    } catch (e) {
      await ctx.close();
      throw e;
    }
  }
  if (profileOnce) {
    try {
      await panel.waitForSelector('.product', { state: 'attached' });
      await panel.evaluate(() => { show('inbox'); busy(true); });
      const preview = await inbox.preview({
        ...inbox.view(), ids: [], path: defaultPath, topic: 'auto',
      });
      if (preview.empty) fail(preview.empty);
      if (!preview.once || preview.key !== profileOnce.photo || hash(preview.text) !== profileOnce.text)
        fail('Ảnh hoặc nội dung đã thay đổi từ lúc duyệt. Chưa gửi.');
      report('Đã khớp bản xem trước · ' + preview.topic + ' · ' + preview.position);
      const result = await handle('profileOnce', { id: preview.once, confirm: true });
      report(JSON.stringify({ attempted: result.attempted, ...result.outcome }));
      profileOnce = null;
      await panel.evaluate(result => {
        state = result;
        busy(false);
        historyList();
        renderPlans();
        show('history');
        msg(result.outcome.text, result.outcome.kind !== 'ok');
      }, result).catch(() => {});
      if (!result.attempted && result.outcome.kind !== 'ok') fail(result.outcome.text);
    } catch (e) {
      await ctx.close();
      throw e;
    }
  }
  if (folderDraft?.url) {
    try {
      previewTimer.schedule({ url: folderDraft.url, at: folderDraft.at || Date.now() + folderDraft.delayMs });
    } catch (e) {
      await ctx.close();
      throw e;
    }
  }
  if (draftOnly && !previewTimer && !test)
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
  // Telegram waits for the next tap. Start the next request as soon as this
  // batch is processed, with a delay on errors or when Telegram is disabled.
  let serviceTimer, closed=false;
  const poll=async()=>{
    const ready=!switching && await services.tick().catch(()=>false);
    if (!closed) serviceTimer=setTimeout(poll,ready?80:1500).unref();
  };
  if (services && !test) void poll();
  const directoryTimer = !directory || test ? null : setInterval(()=>directory.tick(), 60000);
  if (directoryTimer) void directory.tick();
  directoryTimer?.unref();
  const healthTimer = !services || test || draftOnly ? null : setInterval(()=>{
    idle().catch(()=>{});
    monitor().catch(()=>{});
  },10000);
  healthTimer?.unref();
  const cleanup = () => {
    clearInterval(healthTimer);
    previewTimer?.cancel();
    closed=true;
    clearTimeout(serviceTimer);
    clearInterval(directoryTimer);
    clearInterval(clock);
    power.stop();
    vision.close().catch(() => {});
    lifetime.emit('close');
  };
  if (!lazy) ctx.once('close', cleanup);
  return { get ctx(){return ctx;}, get panel(){return panel;}, store, planner, inbox, requestExit,
    services, lifetime, idle, monitor, useBrowser,
    healthy:()=>!services?.hung() && !(leases && Date.now()-lastProgress>10*60000) };
}
module.exports = { launch };
async function main() {
  if (!managed) {
    await require('./lib/supervisor.cjs').lock(localFolder);
  } else {
    // A detached worker must never keep polling or posting beside a replacement.
    process.once('disconnect',()=>process.exit(1));
  }
  const tray = process.argv.includes('--tray'),
    background = tray && process.argv.includes('--background');
  const option = (key) => process.argv.find((s) => s.startsWith(key + '='))?.slice(key.length + 1);
  const inspectGroup = process.argv.includes('--inspect-group') ? {
    sync: process.argv.includes('--sync-directory'),
    joined: process.argv.includes('--joined'),
    rules: process.argv.includes('--rules'),
    find: option('--find'), url: option('--group'), post: option('--check-post'),
    resolve: process.argv.includes('--resolve-verified'),
  } : null;
  const scheduleGroup = process.argv.includes('--schedule-group') ? {
    at: Date.parse(option('--at')),
    limit: option('--max-groups') === undefined ? null : Number(option('--max-groups')),
    next: option('--next-group') ? {
      url: option('--next-group'), name: option('--next-group-name'), at: Date.parse(option('--next-at')),
    } : null,
    confirm: process.argv.includes('--confirm-scheduled-post') && !process.argv.includes('--review-group'),
  } : null;
  const groupOnce = (process.argv.includes('--review-group') || scheduleGroup) ? {
    profile: option('--confirm-profile'), source: option('--from-history'),
    photo: option('--photo-sha256'), text: option('--text-sha256'),
    rendered: option('--rendered-sha256'), url: option('--group'), name: option('--group-name'),
  } : null;
  const profileOnce = process.argv.includes('--profile-once') ? {
    profile: option('--confirm-profile'),
    photo: option('--photo-sha256'),
    text: option('--text-sha256'),
    audience: option('--audience'),
  } : null;
  const folderDraft = process.argv.includes('--folder-draft') ? {
    url: option('--group'),
    at: Number(option('--at')),
    delayMs: Number(option('--delay-seconds')) * 1000,
  } : null;
  const report = (s) => {
    if (tray) process.stdout.write('VD:' + s + '\n');
    else if (folderDraft || profileOnce || inspectGroup || groupOnce) process.stdout.write(s + '\n');
  };
  await launch({
    inspectGroup,
    groupOnce,
    scheduleGroup,
    profileOnce,
    folderDraft,
    openTelegram: process.argv.includes('--telegram-setup') || process.env.VUDAT_OPEN_TELEGRAM === '1',
    draftOnly: process.argv.includes('--draft-only'),
    background,
    tray,
    handoff: tray && process.argv.includes('--switch'),
    report,
  })
    .then(({ lifetime, requestExit, healthy }) => {
      if (!tray) return;
      const tick=managed && setInterval(()=>{
        if (process.connected && healthy()) process.send('pulse');
      },15000);
      if (managed) process.send('ready');
      const input = require('node:readline').createInterface({ input: process.stdin });
      input.on('line', (value) => {
        if (value === 'OPEN' && background) requestExit('OPEN');
        if (value === 'EXIT') requestExit();
      });
      lifetime.once('close', () => {
        clearInterval(tick);
        input.close();
        process.stdin.pause();
        if (managed) process.removeAllListeners('disconnect');
      });
      report(background ? 'HIDDEN' : 'READY');
    });
}
if (require.main===module) main().catch(e=>{
  console.error(brief(e));
  process.exitCode=1;
  if (process.connected) process.exit(1);
});
