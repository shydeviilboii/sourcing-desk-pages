const form = document.querySelector('#form');
const container = document.querySelector('#results');
const status = document.querySelector('#status');
const products = document.querySelector('#products');
const sellers = document.querySelector('#sellers');
const external = document.querySelector('#external');
const submit = form.querySelector('[type=submit]');
const productFilters = document.querySelector('#product-filters');
const sellerFilters = document.querySelector('#seller-filters');
const sellerQuery = sellerFilters.querySelector('[name=query]');
const minRelated = sellerFilters.querySelector('[name=minRelated]');
const relatedSort = sellerFilters.querySelector('[value=related]');
const sellerSort = sellerFilters.querySelector('[name=sellerSort]');
const sessions = { products:{}, sellers:{} };
const badgeNames = { personal:'개인 매물', inspection:'검수 서비스', account:'계정 검증·보증',
  shipping:'무료 배송', elite:'추천 상점', selected:'엄선 상품', resale:'재판매' };
const conditionNames = { 全新:'새 상품', 未使用:'미사용', 几乎全新:'거의 새 상품',
  轻微使用:'가벼운 사용감', 明显使用:'뚜렷한 사용감', 二手:'중고', 全新未使用:'미사용', 全新未拆:'미개봉', 未拆封:'미개봉', '95新':'거의 새 상품' };
const typeNames = { personal:'개인 매물', elite:'추천 상점', individualBusiness:'개인 운영', business:'사업자' };
const gradeNames = ['낮음','보통','양호','우수','매우 높음'];
let active = 'products';

function displayText(content) {
  return content.replaceAll('시엔위', '').replace(/ {2,}/g, ' ').trim();
}

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = displayText(content);
  return node;
}

function marketplaceAppLink(title, href, type) {
  let page;
  try { page = new URL(href); } catch { return null; }
  if (page.origin !== 'https://www.goofish.com' || page.username || page.password) return null;
  const seller = type === 'seller';
  const id = page.searchParams.get(seller ? 'userId' : 'id');
  if (seller ? page.pathname !== '/personal' || !/^\d{3,30}$/u.test(id ?? '')
    : page.pathname !== '/item' || !/^\d{5,20}$/u.test(id ?? '')) return null;
  const node = element('a', title);
  node.href = seller ? 'fleamarket://personalPage?userid=' + id : 'fleamarket://awesome_detail?itemId=' + id;
  node.className = 'marketplace-app-link';
  return node;
}

function appendMetrics(card, row) {
  const metrics = element('dl', '');
  for (const [label, value] of [
    ['후기', row.reviews], ['판매 중', row.active], ['전체 상품', row.total], ['판매 완료', row.sold],
    ['관련 매물', row.related], ['팔로워', row.followers],
  ]) {
    if (value == null) continue;
    const item = element('div', '');
    item.append(element('dt', label), element('dd', value.toLocaleString('ko-KR')));
    metrics.append(item);
  }
  if (metrics.children.length) card.append(metrics);
}

const formatPrice = (price) => '¥' + price.toLocaleString('ko-KR', { maximumFractionDigits: 2 });

const sellerNames = new Map();

async function prepareSellerNames(sellers) {
  const names = [...new Set(sellers.map((row) => displayText(row.name ?? '')))]
    .filter((name) => /\p{Script=Han}/u.test(name) && name.length <= 150 && !sellerNames.has(name));
  for (let start = 0; start < names.length; start += 6) {
    await Promise.all(names.slice(start, start + 6).map(async (name) => {
      try {
        const { ok, data } = await requestSearch('/api/seller-name', { name });
        if (ok && typeof data.name === 'string') sellerNames.set(name, data);
      } catch { /* A failed translation should still show the seller’s original name. */ }
    }));
  }
}

function sellerNameHeading(name) {
  const data = sellerNames.get(name);
  const translated = displayText(data?.name ?? '');
  if (!translated || translated === name) return element('h2', name);
  const row = element('div', '');
  row.className = 'seller-name-row';
  const heading = element('h2', '');
  heading.className = 'seller-name-card';
  const korean = element('span', translated);
  korean.className = 'seller-name-face';
  const original = element('span', name);
  original.className = 'seller-name-face seller-name-original';
  original.lang = 'zh';
  original.setAttribute('aria-hidden', 'true');
  heading.append(korean, original);
  const button = element('button', '원문 보기');
  button.type = 'button';
  button.className = 'seller-name-toggle';
  const reading = data.kind === 'reading' ? element('span', '한자 읽기') : null;
  if (reading) reading.className = 'seller-name-note';
  button.addEventListener('click', () => {
    const flipped = heading.classList.toggle('is-flipped');
    korean.setAttribute('aria-hidden', String(flipped));
    original.setAttribute('aria-hidden', String(!flipped));
    button.textContent = flipped ? '한국어 보기' : '원문 보기';
    if (reading) reading.hidden = flipped;
  });
  row.append(heading, button);
  if (reading) row.append(reading);
  return row;
}

function appendSellerActions(card, row) {
  const profile = marketplaceAppLink('앱에서 셀러 프로필 열기', row.url, 'seller');
  const actions = element('div', '');
  const feedback = element('p', '');
  const manual = element('input', '');
  actions.className = 'seller-actions';
  feedback.setAttribute('role', 'status');
  feedback.className = 'seller-action-status';
  manual.readOnly = true;
  manual.hidden = true;

  function addCopy(label, value, instructions) {
    const button = element('button', label);
    button.type = 'button';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(value);
        manual.hidden = true;
        feedback.textContent = '복사했어요. ' + instructions;
      } catch {
        manual.value = value;
        manual.setAttribute('aria-label', label);
        manual.hidden = false;
        manual.focus();
        manual.select();
        feedback.textContent = '선택된 주소 또는 이름을 복사하세요. ' + instructions;
      }
    });
    actions.append(button);
  }

  if (profile) {
    actions.append(profile);
    addCopy('앱 주소 복사', profile.href, 'Safari 주소창에 붙여넣으면 앱으로 연결을 시도해요.');
  }
  if (row.name?.trim()) {
    addCopy('원문 닉네임 복사', row.name.trim(), '판매 앱의 검색창에 붙여넣으세요.');
  }
  if (actions.children.length) card.append(actions, feedback, manual);
}

function appendSeller(card, row) {
  const name = displayText(row.name ?? '') || '셀러 프로필';
  const header = element('header', '');
  header.className = 'seller-header';
  const avatar = element('span', [...(displayText(sellerNames.get(name)?.name ?? '') || name)].slice(0, 2).join(''));
  avatar.className = 'seller-avatar';
  avatar.setAttribute('aria-hidden', 'true');
  if (row.avatar) {
    const photo = element('img', '');
    photo.alt = '';
    photo.loading = 'lazy';
    photo.addEventListener('error', () => photo.remove(), { once: true });
    photo.src = row.avatar;
    avatar.append(photo);
  }
  const identity = element('div', '');
  identity.append(sellerNameHeading(name));
  const detail = [row.region, ...(row.types ?? []).map((key) => typeNames[key])].filter(Boolean);
  if (detail.length) identity.append(element('p', detail.join(' · ')));
  const grade = gradeNames[row.grade - 1];
  header.append(avatar, identity);
  if (grade) {
    const credit = element('p', '판매자 신용 · ' + grade + ' (' + row.gradeText + ')');
    credit.className = 'seller-credit';
    header.append(credit);
  }
  card.append(header);
  appendMetrics(card, row);
  const hasProfileMetrics = [row.reviews, row.active, row.total, row.sold, row.followers].some((value) => value != null);
  if (row.missing.length) card.append(element('p', '조건 확인 필요 · ' + row.missing.join(', ')));

  const analysis = row.analysis;
  if (!grade && !hasProfileMetrics && !detail.length && !row.avatar) {
    card.append(element('p', '공개 검색에 없는 정보는 판매 앱의 프로필에서 확인할 수 있어요.'));
  }
  if (analysis?.count) {
    card.append(element('h3', '매물 분석'));
    const summary = ['공개 검색에서 연결된 매물 ' + analysis.count + '개'];
    if (analysis.priced) {
      const range = analysis.low === analysis.high ? formatPrice(analysis.low) : formatPrice(analysis.low) + '–' + formatPrice(analysis.high);
      summary.push('가격 ' + range + ' · 가격 확인 ' + analysis.priced + '개');
      if (analysis.priced > 1) summary.push('중앙값 ' + formatPrice(analysis.median));
    } else summary.push('가격 미확인');
    card.append(element('p', summary.join(' · ')));
    if (analysis.categories.length) {
      card.append(element('p', '상품군 · ' + analysis.categories.map(([label, count]) => label + ' ' + count + '개').join(' · ')));
    }
    card.append(element('h3', '대표 매물'));
    const listings = element('ul', '');
    listings.className = 'seller-listings';
    for (const item of row.listings) {
      const entry = element('li', '');
      const title = displayText(item.title) || '상품';
      const appLink = marketplaceAppLink(title, item.url, 'item');
      if (appLink) entry.append(appLink);
      const facts = [item.price == null ? '' : formatPrice(item.price), conditionNames[item.condition] ?? item.condition, item.size].filter(Boolean);
      if (facts.length) entry.append(element('p', facts.join(' · ')));
      listings.append(entry);
    }
    card.append(listings);
  }
  appendSellerActions(card, row);
}

function render() {
  const { data, error, loading, translating, productProgress } = sessions[active];
  const isProduct = active === 'products';
  products.setAttribute('aria-pressed', String(isProduct));
  sellers.setAttribute('aria-pressed', String(!isProduct));
  productFilters.hidden = productFilters.disabled = !isProduct;
  sellerFilters.hidden = sellerFilters.disabled = isProduct;
  submit.disabled = Boolean(loading);
  container.replaceChildren();
  container.setAttribute('aria-busy', String(Boolean(loading)));
  status.classList.toggle('empty', !data || !data[active].length);
  if (!data) {
    const progress = translating ? '셀러 이름을 번역하는 중…' : '공개 검색 결과를 불러오는 중…';
    status.textContent = error ?? (loading ? productProgress || progress : '검색어와 필요한 조건을 입력해 주세요.');
    return;
  }
  const matches = data[active];
  const details = [];
  if (isProduct && data.searchTerms?.length) details.push('검색어 ' + data.searchTerms.join(' / '));
  if (typeof data.providerResults === 'number') details.push('Brave 웹 결과 ' + data.providerResults + '건');
  if (isProduct) details.push('식별된 매물 ' + data.indexed + '개');
  if (isProduct && data.priceStats) {
    const { unknown, outside } = data.priceStats;
    details.push('가격 범위 밖 ' + outside + '개', '가격 미확인 ' + unknown + '개');
  }
  if (data.partial) details.push('일부 검색 응답 누락');
  if (isProduct && data.queryTranslation === 'partial') details.push('일부 단어만 번역됨');
  if (isProduct && data.queryTranslation === 'unavailable') details.push('번역 응답 없이 원문으로 검색');
  const unknownMatches = isProduct ? matches.filter((row) => row.missing.includes('가격')).length : 0;
  status.textContent = (isProduct
    ? (matches.length ? '상품 후보 ' + matches.length + '개' + (unknownMatches ? ' (가격 미확인 ' + unknownMatches + '개 포함)' : '') : '조건에 맞는 공개 상품 후보가 없어요.')
    : (matches.length ? '셀러 ' + matches.length + '명' : '공개 프로필이 확인되고 조건에 맞는 셀러가 없어요.'))
    + (details.length ? ' · ' + displayText(details.join(' · ')) : '');
  for (const row of matches) {
    const card = element('article', '');
    card.className = 'result-card';
    if (isProduct) {
      card.append(element('h2', displayText(row.title) || '상품'));
      if (row.price !== null) {
        const price = element('p', '¥' + row.price.toLocaleString('ko-KR'));
        price.className = 'listing-price';
        card.append(price);
      }
      const info = [row.size, conditionNames[row.condition] ?? row.condition, row.region,
        row.days == null ? null : row.days < 1 ? '1일 이내 등록' : Math.ceil(row.days) + '일 이내 등록',
        ...row.badges.map((key) => badgeNames[key])].filter(Boolean);
      if (info.length) card.append(element('p', info.join(' · ')));
      if (row.missing.length) card.append(element('p', '확인 필요 · ' + row.missing.join(', ')));
      if (row.description) card.append(element('p', row.description));
      const listing = marketplaceAppLink('앱에서 상품 열기', row.url, 'item');
      if (listing) card.append(listing);
      const seller = marketplaceAppLink('앱에서 셀러 프로필 열기', row.seller, 'seller');
      if (seller) card.append(listing ? ' · ' : '', seller);
    } else {
      appendSeller(card, row);
    }
    container.append(card);
  }
}

function updateSellerOptions() {
  const hasQuery = Boolean(sellerQuery.value.trim());
  minRelated.disabled = relatedSort.disabled = !hasQuery;
  if (!hasQuery && sellerSort.value === 'related') sellerSort.value = 'reviews';
  document.querySelector('#related-hint').hidden = hasQuery;
}

function updateExternalSearch() {
  const { query, exclude, size = '' } = Object.fromEntries(new FormData(form));
  const excluded = exclude.split(/[,，]/u).map((word) => word.trim()).filter(Boolean)
    .map((word) => '-"' + word.replaceAll('"', '') + '"');
  external.href = 'https://www.google.com/search?' + new URLSearchParams({ q: [query.trim(), size.trim(),
    active === 'products' ? 'site:goofish.com/item' : 'site:goofish.com/personal', ...excluded].filter(Boolean).join(' ') });
}
const presetKey = 'sourcing-desk.filter-presets.v1';
const presetPanel = document.querySelector('#presets');
const presetList = document.querySelector('#preset-list');
const presetName = document.querySelector('#preset-name');
const presetForm = document.querySelector('#preset-form');
const presetStatus = document.querySelector('#preset-status');
const presetLoad = document.querySelector('#preset-load');
const presetDelete = document.querySelector('#preset-delete');
const excludedTerms = form.elements.namedItem('exclude');

function filterControls() {
  const fieldset = active === 'products' ? productFilters : sellerFilters;
  return [...fieldset.querySelectorAll('input[name], select[name]'), excludedTerms];
}

function readPresets(mode = active) {
  try {
    const items = JSON.parse(localStorage.getItem(presetKey + '.' + mode) ?? '[]');
    return Array.isArray(items) ? items.filter((item) => typeof item?.name === 'string' && Array.isArray(item.values)) : [];
  } catch {
    return [];
  }
}

function showPresets(selected = '') {
  presetPanel.querySelector('summary').textContent = (active === 'products' ? '상품' : '셀러') + ' 필터 세트';
  const presets = readPresets();
  const placeholder = element('option', presets.length ? '세트 선택' : '저장된 세트 없음');
  placeholder.value = '';
  presetList.replaceChildren(placeholder);
  for (const { name } of presets) {
    const option = element('option', '');
    option.textContent = name;
    option.value = name;
    presetList.append(option);
  }
  presetList.value = presets.some(({ name }) => name === selected) ? selected : '';
  presetLoad.disabled = presetDelete.disabled = !presetList.value;
}

function storePresets(items, selected, message) {
  try {
    localStorage.setItem(presetKey + '.' + active, JSON.stringify(items));
    showPresets(selected);
    presetStatus.textContent = message;
  } catch {
    presetStatus.textContent = '이 브라우저에서 필터 세트를 저장할 수 없어요.';
  }
}

presetList.addEventListener('change', () => {
  presetLoad.disabled = presetDelete.disabled = !presetList.value;
  presetStatus.textContent = '';
});

presetForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = presetName.value.trim();
  if (!name) {
    presetStatus.textContent = '세트 이름을 입력해 주세요.';
    return;
  }
  const controls = filterControls().filter((input) => !input.disabled);
  const values = controls.filter((input) => input.type !== 'checkbox' || input.checked)
    .map((input) => [input.name, input.value]);
  const items = readPresets();
  const existing = items.find((item) => item.name === name);
  if (existing) existing.values = values;
  else items.push({ name, values });
  storePresets(items, name, existing ? '세트를 업데이트했어요.' : '세트를 저장했어요.');
});

presetLoad.addEventListener('click', () => {
  const saved = readPresets().find(({ name }) => name === presetList.value);
  if (!saved) return;
  const values = new URLSearchParams(saved.values.filter((pair) =>
    Array.isArray(pair) && pair.length === 2 && pair.every((value) => typeof value === 'string')));
  for (const input of filterControls()) {
    const value = values.get(input.name);
    if (input.type === 'checkbox') {
      input.checked = values.getAll(input.name).includes(input.value);
    } else if (input.tagName === 'SELECT') {
      const option = [...input.options].find((choice) => choice.value === value);
      input.value = option?.value ?? input.options[0]?.value ?? '';
    } else {
      input.value = value ?? '';
    }
  }
  updateSellerOptions();
  updateExternalSearch();
  presetName.value = saved.name;
  presetStatus.textContent = '저장한 조건을 불러왔어요.';
});

presetDelete.addEventListener('click', () => {
  const name = presetList.value;
  if (!name || !window.confirm('“' + name + '” 필터 세트를 삭제할까요?')) return;
  storePresets(readPresets().filter((item) => item.name !== name), '', '세트를 삭제했어요.');
  if (presetName.value === name) presetName.value = '';
});

window.addEventListener('storage', (event) => {
  if (event.key === null || event.key === presetKey + '.' + active) showPresets(presetList.value);
});
showPresets();

for (const [name, button] of [['products', products], ['sellers', sellers]]) {
  button.addEventListener('click', () => {
    if (active !== name) {
      active = name;
      presetName.value = '';
      presetStatus.textContent = '';
      showPresets();
    }
    render();
    updateExternalSearch();
  });
}
form.addEventListener('input', () => { updateSellerOptions(); updateExternalSearch(); });
updateSellerOptions();
updateExternalSearch();

const connection = document.querySelector('#connection');
const checkConnection = document.querySelector('#check-connection');
const connectionStatus = document.querySelector('#connection-status');
const apiKeyInput = form.elements.namedItem('apiKey');
const pagesHosted = window.location.hostname.endsWith('.github.io');
const configuredOrigin = document.querySelector('meta[name="search-api-origin"]')?.content.trim();
const configuredApi = configuredOrigin ? new URL(configuredOrigin) : null;
const protectedSearch = pagesHosted || configuredApi?.protocol === 'https:';
const searchOrigin = protectedSearch
  ? (configuredApi?.protocol === 'https:' ? configuredApi.origin : '')
  : window.location.origin;
const deskCode = document.querySelector('#desk-code');
document.querySelector('#api-availability').hidden = Boolean(searchOrigin);
document.querySelector('#api-key-field').hidden = protectedSearch;
apiKeyInput.disabled = protectedSearch;
document.querySelector('#desk-code-field').hidden = !protectedSearch || !searchOrigin;
deskCode.disabled = !protectedSearch || !searchOrigin;
if (protectedSearch) {
  document.querySelector('#connection-hint').textContent = 'Brave 키는 검색 서버에 저장돼요. 이 화면에서는 개인 접속 코드만 사용해요.';
  checkConnection.disabled = !searchOrigin;
}

async function requestSearch(path, payload) {
  if (!searchOrigin) throw new Error('GitHub Pages에 자동 검색 서버가 아직 연결되지 않았어요.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const headers = { 'content-type': 'application/json' };
    const code = deskCode.value.trim();
    if (protectedSearch) {
      if (!/^[A-Za-z0-9_-]{24,128}$/.test(code)) {
        connection.open = true;
        throw new Error('개인 접속 코드를 입력해 주세요.');
      }
      headers.authorization = 'Bearer ' + code;
    }
    const response = await fetch(new URL(path, searchOrigin), {
      redirect: 'error', credentials: protectedSearch ? 'omit' : 'same-origin', method: 'POST',
      headers, body: JSON.stringify(payload), signal: controller.signal,
    });
    if (!response.headers.get('content-type')?.includes('application/json')) {
      if (response.redirected || response.status === 401 || response.status === 403) {
        throw new Error('검색 서버 접근 권한을 확인할 수 없어요.');
      }
      throw new Error('검색 서버에서 예상과 다른 응답을 받았어요. 잠시 후 다시 시도해 주세요.');
    }
    const data = await response.json();
    if (data.code === 'access_required') connection.open = true;
    return { ok: response.ok, data };
  } catch (error) {
    if (controller.signal.aborted) throw new Error('응답 시간이 초과됐어요. 잠시 후 다시 시도해 주세요.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

let keyRevision = 0;
for (const credentialInput of [apiKeyInput, deskCode]) {
  credentialInput.addEventListener('input', () => {
    keyRevision += 1;
    connectionStatus.textContent = '';
  });
}
checkConnection.addEventListener('click', async () => {
  checkConnection.disabled = true;
  connectionStatus.textContent = 'Brave Search 연결 확인 중…';
  const revision = keyRevision;
  let message;
  try {
    const { ok, data } = await requestSearch('/api/connection', { apiKey: apiKeyInput.value });
    message = ok && data.connected ? 'Brave Search 연결이 확인됐어요.' : data.error;
  } catch (error) {
    message = error.message;
  } finally {
    checkConnection.disabled = false;
  }
  if (revision === keyRevision) connectionStatus.textContent = message || '연결을 확인하지 못했어요.';
});

let productTranslator;

function runProductTranslation(query, onProgress) {
  productTranslator ??= new Worker(new URL('./product-translation-worker.js', import.meta.url), { type: 'module' });
  const worker = productTranslator;
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish('', true), 180000);
    function finish(text, restart = false) {
      clearTimeout(timer);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      if (restart) {
        worker.terminate();
        productTranslator = undefined;
      }
      resolve(text);
    }
    function onMessage({ data }) {
      if (data.stage) onProgress(data.stage);
      else finish(typeof data.text === 'string' ? data.text : '', data.failed === true);
    }
    function onError() {
      finish('', true);
    }
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage(query);
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const session = sessions[active];
  if (session.loading) return;
  const values = new FormData(form);
  const filters = Object.fromEntries(values);
  filters.mode = active;
  filters.badges = values.getAll('badges');
  filters.includeUnknown = filters.includeUnknown === 'on';
  filters.includeSellerUnknown = filters.includeSellerUnknown === 'on';
  Object.assign(session, { loading:true, data:undefined, error:undefined });
  render();
  try {
    if (filters.mode === 'products' && /\p{Script=Hangul}/u.test(filters.query ?? '')) {
      const prepared = await requestSearch('/api/product-query', { query: filters.query, apiKey: filters.apiKey });
      if (!prepared.ok) {
        session.error = prepared.data.error;
        if (prepared.data.code === 'key_required') connection.open = true;
        return;
      }
      if (prepared.data.status !== 'complete') {
        session.productProgress = '기기에서 검색어 번역을 준비하는 중…';
        if (sessions[active] === session) render();
        try {
          filters.deviceTranslation = await runProductTranslation(filters.query, (stage) => {
            session.productProgress = stage === 'loading'
              ? '무료 번역 모델을 받는 중… 처음에는 약 240 MB를 내려받아요.'
              : '기기에서 검색어를 번역하는 중…';
            if (sessions[active] === session) render();
          });
        } catch { /* Use the hosted translation fallback if the device cannot start the model. */ }
        session.productProgress = '';
        if (sessions[active] === session) render();
      }
    }
    const { ok, data } = await requestSearch('/api/search', filters);
    if (ok) {
      if (session === sessions.sellers && data.sellers.length) {
        session.translating = true;
        if (sessions[active] === session) render();
        await prepareSellerNames(data.sellers);
      }
      session.data = data;
    }
    else {
      session.error = data.error;
      if (data.code === 'key_required' || data.code === 'key_rejected') connection.open = true;
    }
  } catch (error) {
    session.error = error instanceof TypeError
      ? '검색기에 접속하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.'
      : error.message;
  } finally {
    session.loading = session.translating = false;
    session.productProgress = '';
    if (sessions[active] === session) render();
  }
});
