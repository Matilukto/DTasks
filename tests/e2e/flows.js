import { sleep, until, ok, eq, addDays } from './lib.js';
import { seedTasks, seedPastDays } from './seed.js';

const ring = (app) => app.$('.ring')?.getAttribute('aria-label') ?? null;
const rows = (app) => app.$$('ul.tasks li.task');
const rowTitles = (app) => rows(app).map((li) => app.text(app.$('.title', li)));
const sheetOpen = (app) => app.$('.backdrop .sheet');
const sheetClosed = (app) => !app.$('.backdrop');
const planRows = (app) => app.$$('.plan-row');
const tick = (app, title) => app.tap(app.$('.title', rows(app).find((li) => app.text(app.$('.title', li)) === title)), 2);

export const flows = [
  { name: 'first-run', async run(app) {
    const empty = await until(() => app.$('.empty'), { what: 'empty message' });
    ok(app.text(empty).includes('No tasks today'), `empty text was "${app.text(empty)}"`);
    const tabs = app.$$('#tabbar button');
    eq(tabs.map((b) => app.text(b)), ['Today', 'Plan', 'History', 'Settings'], 'tab labels');
    eq(app.$$('#tabbar button.active').map((b) => b.dataset.tab), ['today'], 'active tab');
    eq(app.$('#tabbar button.active').getAttribute('aria-current'), 'page', 'aria-current');
    ok(app.$('h1.big'), 'Today heading missing');
  } },

  { name: 'plan-add-daily-task', async run(app) {
    app.win.prompt = () => 'Work';
    app.tab('plan');
    await until(() => app.byText('button.add-link', '+ Add daily task'), { what: 'Add daily task link' });
    ok(app.$('.empty') && app.text(app.$('.empty')).includes('No daily tasks'), 'expected empty daily list');
    app.click(app.byText('button.add-link', '+ Add daily task'));
    await until(() => sheetOpen(app), { what: 'task sheet' });
    const save = () => app.$('.sheet .btn-primary');
    const input = app.$('.sheet input.field');
    eq(save().disabled, true, 'Save disabled with empty title');
    app.type(input, 'Plan task one');
    eq(save().disabled, false, 'Save enabled once titled');
    app.type(input, '   ');
    eq(save().disabled, true, 'Save disabled for blank title');
    app.type(input, 'Plan task one');
    const wds = () => app.$$('.sheet .wd');
    eq(wds().length, 7, 'weekday buttons');
    ok(wds().every((b) => b.getAttribute('aria-pressed') === 'true'), 'all weekdays start selected');
    app.click(wds()[0]);
    eq(wds()[0].getAttribute('aria-pressed'), 'false', 'Monday toggles off');
    wds().forEach((b) => { if (b.getAttribute('aria-pressed') === 'true') app.click(b); });
    eq(save().disabled, true, 'Save disabled with no weekdays');
    wds().forEach((b) => app.click(b));
    ok(wds().every((b) => b.getAttribute('aria-pressed') === 'true'), 'all weekdays re-selected');
    eq(save().disabled, false, 'Save enabled with weekdays');
    // Redrawing keeps the typed title.
    eq(app.$('.sheet input.field').value, 'Plan task one', 'title kept after weekday redraw');
    app.click(app.byText('.sheet .pick.new', '+ New tag'));
    await until(() => app.byText('.sheet .pick.tag.on', 'Work'), { what: 'new tag selected' });
    app.click(save());
    await until(() => sheetClosed(app), { what: 'sheet to close' });
    const row = await until(() => planRows(app).find((r) => app.text(r).includes('Plan task one')), { what: 'plan row' });
    eq(app.text(app.$('.chip.tag', row)), 'Work', 'plan row tag chip');
    ok(app.text(app.$('.days', row)) === 'Every day', `repeat label "${app.text(app.$('.days', row))}"`);
    app.tab('today');
    await until(() => rows(app).length === 1, { what: 'task on Today' });
    eq(rowTitles(app), ['Plan task one'], 'Today titles');
    eq(app.text(app.$('.chip.tag', rows(app)[0])), 'Work', 'Today tag chip');
  } },

  { name: 'today-ticking', async run(app) {
    await seedTasks(app, ['Tick A', 'Tick B', 'Tick C']);
    await until(() => rows(app).length === 3, { what: '3 rows' });
    eq(ring(app), '0 of 3 done', 'initial ring');
    app.tap(app.$('.title', rows(app)[0]), 1);
    await sleep(500);
    eq(app.$$('.circle.on').length, 0, 'ticked circles after single tap');
    eq(ring(app), '0 of 3 done', 'ring after single tap');
    app.tap(app.$('.title', rows(app)[0]), 2);
    await until(() => ring(app) === '1 of 3 done', { what: 'ring "1 of 3 done"' });
    eq(rowTitles(app), ['Tick B', 'Tick C', 'Tick A'], 'row order after tick');
    ok(app.$('.circle', rows(app)[2]).classList.contains('on'), 'ticked row circle has class on');
    eq(app.$$('.circle.on').length, 1, 'number of on circles');
    await sleep(450);
    tick(app, 'Tick A');
    await until(() => ring(app) === '0 of 3 done', { what: 'untick' });
    eq(rowTitles(app), ['Tick A', 'Tick B', 'Tick C'], 'row order after untick');
    eq(app.$$('.circle.on').length, 0, 'on circles after untick');
    await sleep(450);
    tick(app, 'Tick B');
    await until(() => ring(app) === '1 of 3 done', { what: 'tick B' });
    await app.reload();
    await until(() => ring(app) === '1 of 3 done', { what: 'tick to survive reload' });
    eq(rowTitles(app), ['Tick A', 'Tick C', 'Tick B'], 'order after reload');
    ok(app.$('.circle', rows(app)[2]).classList.contains('on'), 'circle on after reload');
  } },

  { name: 'custom-day', async run(app) {
    await seedTasks(app, ['Alpha', 'Beta']);
    const stub = { confirms: [] };
    app.win.confirm = (m) => { stub.confirms.push(m); return true; };
    const future = addDays(app.todayKey(), 3);
    app.tab('plan');
    app.click(await until(() => app.byText('.seg button', 'Custom days'), { what: 'Custom days segment' }));
    const input = await until(() => app.$('.date-input'), { what: 'date input' });
    input.value = future;
    input.dispatchEvent(new app.win.Event('change', { bubbles: true }));
    await until(() => app.$('.back-link') && app.$('section.plan h1'), { what: 'day editor' });
    ok(app.text(app.$('section.plan h1')).length > 4, 'day editor heading');
    app.click(app.byText('.plan-row', 'Alpha') ?? app.hasText('.plan-row', 'Alpha'));
    await until(() => sheetOpen(app), { what: 'action sheet' });
    app.click(app.byText('.sheet button.sheet-action', 'Skip for this day'));
    await until(() => sheetClosed(app) && app.byText('.chip.skip', 'Skipped'), { what: 'Skipped chip' });
    ok(app.$('.title.struck'), 'skipped title struck');
    app.click(app.byText('button.add-link', '+ Add task for this day'));
    await until(() => sheetOpen(app), { what: 'add sheet' });
    ok(!app.$('.sheet .wd'), 'one-off sheet has no weekday picker');
    app.type(app.$('.sheet input.field'), 'One-off thing');
    app.click(app.$('.sheet .btn-primary'));
    await until(() => sheetClosed(app) && app.byText('.chip.only', 'Added'), { what: 'Added chip' });
    // Back to the list, which shows the change count.
    app.click(app.$('.back-link'));
    const rowEl = await until(() => app.$('.custom-list .plan-row'), { what: 'custom list row' });
    eq(app.text(app.$('.days', rowEl)), '2 changes', 'change count');
    app.click(rowEl);
    app.click(await until(() => app.byText('button.add-link', '↺ Back to original'), { what: 'Back to original' }));
    await until(() => !app.$('.chip.skip') && !app.$('.chip.only'), { what: 'chips cleared' });
    ok(stub.confirms.length === 1, 'confirm() should be asked once');
    ok(!app.byText('button.add-link', '↺ Back to original'), 'Back to original hidden once clean');
    app.click(app.$('.back-link'));
    const inp = await until(() => app.$('.date-input'), { what: 'date input again' });
    inp.value = addDays(app.todayKey(), -1);
    inp.dispatchEvent(new app.win.Event('change', { bubbles: true }));
    await until(() => app.text(app.$('.form-error')).length > 0, { what: 'inline past-date error' });
    eq(app.text(app.$('.form-error')), 'Pick today or a later date.', 'past date error');
    ok(!app.$('.back-link'), 'must stay on list for a past date');
  } },

  { name: 'edit-today-skip', async run(app) {
    await seedTasks(app, ['Keep me', 'Skip me']);
    await until(() => rows(app).length === 2, { what: '2 rows' });
    app.click(app.byText('button.btn', 'Edit today'));
    await until(() => app.$('.back-link'), { what: 'day editor' });
    app.click(app.hasText('.plan-row', 'Skip me'));
    await until(() => sheetOpen(app), { what: 'action sheet' });
    app.click(app.byText('.sheet button.sheet-action', 'Skip for this day'));
    await until(() => app.byText('.chip.skip', 'Skipped'), { what: 'Skipped chip' });
    app.click(app.$('.back-link'));
    await until(() => app.$('.today') && rows(app).length === 1, { what: 'Today with one row' });
    eq(rowTitles(app), ['Keep me'], 'Today after skip');
    eq(ring(app), '0 of 1 done', 'ring after skip');
  } },

  { name: 'history', async run(app) {
    await seedTasks(app, ['Hist A', 'Hist B']);
    await seedPastDays(app, [{ back: 1, doneCount: 1 }, { back: 2, doneCount: 2 }]);
    app.tab('history');
    await until(() => app.$('.stats'), { what: 'stats' });
    eq(app.$$('.stats .st').length, 3, 'stat tiles');
    eq(app.$$('.stats .st small').map((e) => app.text(e)), ['day streak', 'best streak', 'this month'], 'tile labels');
    ok(app.$$('.cal .sq').length >= 28, 'calendar cells');
    const todayCell = app.$('.cal button.sq.today');
    ok(todayCell, 'today cell should be a tappable button');
    app.click(todayCell);
    await until(() => app.$('.day-head'), { what: 'day view' });
    eq(app.text(app.$('.day-count')), '0/2', 'day count');
    app.tap(app.$('.task .hit .circle'), 2);
    await until(() => app.text(app.$('.day-count')) === '1/2', { what: 'tick in day view' });
    eq(app.$$('.circle.on').length, 1, 'on circles');
    app.click(app.byText('.back-link', '‹ History'));
    await until(() => app.$('.cal'), { what: 'back to overview' });
    // A past day.
    const past = addDays(app.todayKey(), -1);
    if (past.slice(0, 7) !== app.todayKey().slice(0, 7)) app.click(app.$('button[aria-label="Previous month"]'));
    await until(() => app.$('.cal'), { what: 'calendar' });
    const cell = app.$$('.cal button.sq').find((b) => app.text(b) === String(Number(past.slice(8))));
    ok(cell, 'yesterday cell should be tappable');
    app.click(cell);
    await until(() => app.$('.day-head'), { what: 'past day view' });
    ok(app.$('.title-btn'), 'past day titles are rename buttons');
    eq(app.text(app.$('.day-count')), '1/2', 'yesterday count');
  } },

  { name: 'settings-appearance', async run(app) {
    app.tab('settings');
    const choose = async (label) => {
      app.click(await until(() => app.byText('.seg[aria-label="Appearance"] button', label), { what: `${label} button` }));
      await sleep(50);
    };
    const theme = () => app.doc.documentElement.dataset.theme;
    await choose('Light');
    eq(theme(), 'light', 'theme after Light');
    eq(app.win.localStorage.getItem('dtasks-theme'), 'light', 'stored choice');
    ok(app.byText('.seg button.on', 'Light'), 'Light shows as selected');
    await app.reload();
    eq(theme(), 'light', 'theme after reload');
    app.tab('settings');
    await choose('Dark');
    eq(theme(), 'dark', 'theme after Dark');
    await choose('Match iPhone');
    ok(['light', 'dark'].includes(theme()), `theme after Match iPhone was ${theme()}`);
    eq(app.win.localStorage.getItem('dtasks-theme'), 'system', 'stored system choice');
  } },

  { name: 'settings-backup', async run(app) {
    const [a] = await seedTasks(app, ['RT keep']);
    let shared = null;
    Object.defineProperty(app.win.navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(app.win.navigator, 'share', { value: async (d) => { shared = d; }, configurable: true });
    const confirms = [];
    app.win.confirm = (m) => { confirms.push(m); return true; };
    app.tab('settings');
    await until(() => app.$('.backup-status'), { what: 'backup status' });
    eq(app.text(app.$('.backup-status')), 'Never backed up', 'initial status');
    app.click(app.byText('button.btn-primary', 'Back up now'));
    await until(() => app.text(app.$('.backup-status')) === 'Last backup: today', { what: 'status "Last backup: today"' });
    ok(shared?.files?.[0], 'navigator.share should have received a file');
    ok(/^dtasks-backup-\d{4}-\d{2}-\d{2}\.json$/.test(shared.files[0].name), `file name ${shared.files[0].name}`);
    const json = await shared.files[0].text();
    eq(JSON.parse(json).app, 'daily-tasks', 'backup app id');
    const fileInput = app.$('input[type=file]');
    const feed = (content, name) => {
      const dt = new app.win.DataTransfer();
      dt.items.add(new app.win.File([content], name, { type: 'application/json' }));
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new app.win.Event('change', { bubbles: true }));
    };
    feed('this is not json', 'bad.json');
    await until(() => app.text(app.$('.form-error')) === 'Not a valid backup file', { what: 'invalid backup error' });
    // Valid round trip: add another task, then restore the earlier file.
    await seedTasks(app, ['RT drop']);
    feed(json, 'good.json');
    await until(() => confirms.length === 1, { what: 'restore confirm' });
    ok(/Replace everything/.test(confirms[0]) && /1 tasks/.test(confirms[0]), `confirm text "${confirms[0]}"`);
    await until(() => app.store.state.tasks.filter((t) => !t.deletedAt).length === 1, { what: 'restore to finish' });
    app.tab('plan');
    await until(() => planRows(app).length > 0, { what: 'plan rows' });
    eq(planRows(app).map((r) => app.text(app.$('.title', r))), ['RT keep'], 'plan after restore');
    ok(a.id === app.store.state.tasks[0].id, 'restored task id');
    app.tab('settings');
    await until(() => app.$('.backup-status'), { what: 'settings' });
    eq(app.text(app.$('.form-error')), '', 'error cleared after good restore');
  } },

  { name: 'settings-tags', async run(app) {
    const tag = await app.store.saveTag({ name: 'Alpha', color: '#34a26b' });
    await seedTasks(app, ['Tagged task'], tag.id);
    const confirms = [];
    app.win.confirm = (m) => { confirms.push(m); return true; };
    app.tab('plan');
    await until(() => planRows(app).length === 1, { what: 'plan row' });
    eq(app.text(app.$('.plan-row .chip.tag')), 'Alpha', 'initial chip');
    app.tab('settings');
    app.click(await until(() => app.$('button[aria-label="Edit tag Alpha"]'), { what: 'tag row' }));
    await until(() => sheetOpen(app), { what: 'tag sheet' });
    eq(app.text(app.$('.sheet h2')), 'Edit tag', 'sheet heading');
    app.type(app.$('.sheet input.field'), 'Beta');
    app.click(app.$('.sheet .btn-primary'));
    await until(() => sheetClosed(app) && app.$('button[aria-label="Edit tag Beta"]'), { what: 'rename to show' });
    app.tab('plan');
    await until(() => planRows(app).length === 1, { what: 'plan row' });
    eq(app.text(app.$('.plan-row .chip.tag')), 'Beta', 'chip after rename');
    app.tab('settings');
    app.click(await until(() => app.$('button[aria-label="Edit tag Beta"]'), { what: 'Beta row' }));
    await until(() => sheetOpen(app), { what: 'tag sheet 2' });
    app.click(app.byText('.sheet .btn-danger', 'Delete tag'));
    await until(() => sheetClosed(app) && !app.$('button[aria-label="Edit tag Beta"]'), { what: 'tag removed' });
    ok(confirms.length === 1, 'delete should ask for confirmation');
    ok(app.text(app.$('.empty.small')).includes('No tags yet'), 'empty tags text');
    app.tab('plan');
    await until(() => planRows(app).length === 1, { what: 'plan row' });
    ok(!app.$('.plan-row .chip.tag'), 'chip gone from Plan after tag delete');
  } },
];
