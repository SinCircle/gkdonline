// node entry/src/test/work-read-open.node.cjs <path to typescript.js>
// Synthetic, offline fixtures only. No session, device or server required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.argv[2]);
const root = path.resolve(__dirname, '../main/ets');
const prefs = new Map();
let failWrite = false;
const pref = {
  getSync: (key, fallback) => prefs.get(key) ?? fallback,
  putSync: (key, value) => prefs.set(key, value),
  flushSync() { if (failWrite) throw Error('disk full'); }
};
const calls = [];
let supported = true;
const callsToPreview = {
  canPreview: async () => supported,
  openPreview: async (_, info) => calls.push(info.title)
};
let receipt;
const mocks = {
  '@kit.ArkTS': { url: { URL: { parseURL: (s, base) => new URL(s, base) } } },
  '@kit.ArkData': { preferences: { getPreferencesSync: () => pref },
    uniformTypeDescriptor: { getUniformDataTypeByFilenameExtension: () => 'general.file' } },
  '@kit.PerformanceAnalysisKit': { hilog: { error() {}, warn() {} } },
  '@kit.AbilityKit': { wantConstant: { Flags: { FLAG_AUTH_READ_URI_PERMISSION: 1 } } },
  '@kit.CoreFileKit': { fileUri: { getUriFromPath: p => 'file://' + p },
    fileIo: { accessSync: () => true, readTextSync: () => JSON.stringify(receipt) } },
  '@kit.ArkUI': { window: { getLastWindow: async () => ({ isWindowShowing: () => true }) } },
  '@kit.PreviewKit': { filePreview: callsToPreview },
  '@kit.ShareKit': { systemShare: { SharedData: class {}, ShareController: class {
    async show() { calls.push('share'); }
  }, SelectionMode: {}, SharePreviewMode: {} } },
  '@kit.NetworkKit': {}, '../auth/SessionManager': {}, './HttpClient': {}
};
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const module = { exports: {} };
  cache.set(file, module.exports);
  new Function('require', 'module', 'exports', code)(
    id => mocks[id] ?? load(path.resolve(path.dirname(file), id + '.ets')), module, module.exports);
  return module.exports;
}
const { LocalUiStore } = load(path.join(root, 'data/LocalUiStore.ets'));
const { isWorkRead, workBadgeCount } = load(path.join(root, 'data/WorkModels.ets'));
const { parseWorkDetail } = load(path.join(root, 'api/WorkDetailParser.ets'));
const { workAttachmentResource } = load(path.join(root, 'api/WorkAttachmentParser.ets'));
const { submittedAttachments } = load(path.join(root, 'api/WorkSubmitApi.ets'));
const { presentResource } = load(path.join(root, 'ui/ResourceShare.ets'));

const store = LocalUiStore.get();
store.init({});
const works = ['未交', '待批阅', '已完成'].map((status, i) => ({ id: String(i), status }));
const course = '1:2:3';
assert.equal(workBadgeCount(works, store.readWorkRead(course)), 1);
assert.deepEqual(works.map(w => isWorkRead(w, {})), [false, true, true]);
assert.equal(workBadgeCount(works, store.setWorkRead(course, works[0], true)), 0);
assert.deepEqual(store.readWorkRead('1:2:4'), {});
assert.deepEqual(store.readWorkRead(course), { 0: true });
failWrite = true;
assert.throws(() => store.setWorkRead(course, works[0], false));
assert.equal(store.readWorkRead(course)['0'], true);
failWrite = false;
assert.equal(workBadgeCount(works, store.setWorkRead(course, works[0], false)), 1);
assert.equal(works[0].status, '未交');
assert.equal(isWorkRead({ id: '0', status: '待批阅' }, store.readWorkRead(course)), true);
store.setWorkRead(course, works[1], false);
store.setWorkRead(course, works[2], false);
assert.deepEqual(store.readWorkRead(course), { 1: false, 2: false });
assert.equal(isWorkRead(works[1], store.readWorkRead(course)), false);
assert.equal(isWorkRead(works[1], store.readWorkRead('1:2:4')), true);
assert.equal(workBadgeCount(works, store.readWorkRead(course)), 1);
store.setWorkRead(course, works[1], true);
assert.deepEqual(store.readWorkRead(course), { 2: false });
assert.equal(isWorkRead(works[1], store.readWorkRead(course)), true);
assert.equal(isWorkRead({ id: '3', status: '已截止' }, {}), false);
console.log('PASS submitted defaults, status changes, explicit unread, restoration and course isolation');

const frame = c => `<iframe module="insertAttach" objectid="${c.repeat(32)}" filename="${c}.pdf" filetype="pdf"></iframe>`;
const comment = (label, c) => `<div class="borderBox ans-cc"><h2 class="tit">${label}：</h2><div class="pcon">${frame(c)}</div></div>`;
const src = 'https://cs.mooc.ucas.edu.cn/star3/750_1024/' + '1'.repeat(32) + '.jpg';
const detail = parseWorkDetail(`<title>作业详情</title><h2 class="mark_title">练习</h2>
  ${comment('作业批语', 'a')}<div class="ans-cc"><div class="questionLi" id="question1">
  <div class="mark_name">1. <span class="colorShallow">（简答题）</span>练习${frame('b')}</div>
  <div class="myAnswer">${frame('c')}<div class="stuAnswerContent">${frame('c')}${frame('d')}</div></div>
  <textarea id="answer1">${frame('e').replaceAll('<', '&lt;')}</textarea>
  <div class="stuAnswerContent"><img src="${src}"><img src="https://other.invalid/1.png"></div>
  ${comment('教师批语', 'f')}</div></div>`);
const q = detail.questions[0];
const names = files => files.map(f => f.name);
assert.deepEqual(names(detail.feedbackAttachments), ['a.pdf']);
assert.deepEqual(names(q.attachments), ['b.pdf']);
assert.deepEqual(names(q.answerAttachments), ['c.pdf', 'd.pdf', 'e.pdf', '答题图片1.jpg']);
assert.deepEqual(names(q.feedbackAttachments), ['f.pdf']);
assert.equal(workAttachmentResource(q.answerAttachments[3]).downloadUrl, src);
assert.throws(() => workAttachmentResource({ ...q.answerAttachments[3], imageUrl: 'https://other.invalid' }));
assert.equal(detail.form, undefined);
const form = { key: '1-revision-2', bindings: [{ questionId: '1', name: 'answer1' }] };
receipt = { fields: [{ name: 'unrelated', value: frame('c') }, { name: 'answer1', value: frame('a') }] };
assert.deepEqual(names(submittedAttachments('/local', form)['1']), ['a.pdf']);
receipt.fields[1].value = '';
assert.deepEqual(submittedAttachments('/local', form)['1'], []);
receipt = {};
assert.deepEqual(submittedAttachments('/local', form), {});

async function checkOpen() {
  const ui = { getHostContext: () => ({ startAbility: async want => calls.push(want) }),
    getPromptAction: () => ({ showToast: info => calls.push(info.message) }) };
  const file = { path: '/local/test.pdf', bytes: 200 };
  const open = (share = false) => presentResource(ui, file, 'test.pdf', () => true, share);
  await open();
  assert.deepEqual(calls.splice(0), ['test.pdf']);
  supported = false;
  await open();
  assert.deepEqual(calls.splice(0), [{ uri: 'file:///local/test.pdf', action: 'ohos.want.action.viewData', flags: 1 }]);
  await open(true);
  assert.deepEqual(calls.splice(0), ['share']);
  let visible = true;
  callsToPreview.canPreview = async () => { visible = false; return true; };
  await presentResource(ui, file, 'test.pdf', () => visible);
  assert.deepEqual(calls, []);
  console.log('PASS local read state, badge, rollback, attachment ownership, receipts, preview, fallback, share and page exit');
}
checkOpen().catch(e => { console.error(e); process.exitCode = 1; });
