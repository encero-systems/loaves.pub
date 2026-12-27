// Pure catalog operations, shared by the browser and the tests.
export const PAGE_SIZE = 50;

// The inverse of `tsv_table` in src/site.incn, the one rule for every table the tool writes for the site: a header line
// naming the columns, then one line per row. Tabs separate fields and `;` the items of a list field; a backslash
// escapes the next character, `t`, `n` and `r` standing for a tab, a line break and a carriage return. `name` says
// which table a refusal is about.
const TABLE_ESCAPES = {t: '\t', n: '\n', r: '\r'};

export function parseTable(text, columns, lists, name) {
  const lines = [];
  let line = [], items = [], item = '';
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '\\') {
      const next = text[++index];
      item += TABLE_ESCAPES[next] ?? next;
    } else if (character === ';') {
      items.push(item); item = '';
    } else if (character === '\t' || character === '\n') {
      items.push(item); line.push(items); items = []; item = '';
      if (character === '\n') { lines.push(line); line = []; }
    } else {
      item += character;
    }
  }
  const [header, ...rows] = lines;
  if (!header || header.map(field => field.join(';')).join('\t') !== columns.join('\t')) throw Error(`Invalid ${name}`);
  return rows.map(fields => {
    if (fields.length !== columns.length) throw Error(`Invalid ${name}`);
    const entry = {};
    columns.forEach((column, index) => {
      const values = fields[index];
      if (lists.has(column)) entry[column] = values.length === 1 && values[0] === '' ? [] : values;
      else if (values.length !== 1) throw Error(`Invalid ${name}`);
      else entry[column] = values[0];
    });
    return entry;
  });
}

// assets/search.tsv, written by `search_text` in src/site.incn, and its one reader.
const SEARCH_COLUMNS = ['name', 'latest', 'versions', 'description', 'license', 'build-targets', 'categories', 'keywords'];
const SEARCH_LISTS = new Set(['build-targets', 'categories', 'keywords']);

export function parseSearch(text) {
  return parseTable(text, SEARCH_COLUMNS, SEARCH_LISTS, 'search index').map(entry => {
    entry.versions = Number(entry.versions);
    return entry;
  });
}

export function licenseIdentifiers(expression = '') {
  const tokens = expression.match(/[A-Za-z0-9][A-Za-z0-9.+-]*/g) || [];
  let exception = false;
  const identifiers = [];
  for (const token of tokens) {
    if (token === 'WITH') { exception = true; continue; }
    if (['AND', 'OR'].includes(token)) { exception = false; continue; }
    if (exception) { exception = false; continue; }
    identifiers.push(token);
  }
  return [...new Set(identifiers)];
}

const normalize = value => String(value).toLowerCase().replace(/[-_]/g, ' ');

function licenseMatches(item, license) {
  if (!license) return true;
  if (license.startsWith('id:')) return licenseIdentifiers(item.license).includes(license.slice(3));
  return license.startsWith('expression:') && item.license === license.slice(11);
}

function platformMatches(item, platform) {
  if (!platform) return true;
  if (platform === 'none') return item['build-targets'].length === 0;
  return item['build-targets'].some(target => target.includes(platform));
}

function byParams(params) {
  const sort = params.get('sort');
  const query = normalize(params.get('q') || '').trim();
  const rank = item => {
    const short = normalize(item.name.split('/')[1]);
    return short === query ? 0 : short.startsWith(query) ? 1 : 2;
  };
  return (a, b) => {
    if (sort === 'versions' && a.versions !== b.versions) return b.versions - a.versions;
    const aBuilt = a['build-targets'].length > 0, bBuilt = b['build-targets'].length > 0;
    if (sort === 'builds' && aBuilt !== bBuilt) return Number(bBuilt) - Number(aBuilt);
    if ((!sort || sort === 'name') && query && rank(a) !== rank(b)) return rank(a) - rank(b);
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  };
}

// Every item the parameters select, in the order they list it.
export function matchingPackages(packages, params) {
  const words = normalize(params.get('q') || '').trim().split(/\s+/).filter(Boolean);
  const category = params.get('category') || '';
  const selected = packages.filter(item => {
    const haystack = normalize([item.name, item.description, ...(item.keywords || [])].join(' '));
    return words.every(word => haystack.includes(word))
      && licenseMatches(item, params.get('license') || '')
      && (!category || (item.categories || []).includes(category))
      && platformMatches(item, params.get('platform') || '');
  });
  return selected.sort(byParams(params));
}

// One page of that selection.
export function selectPackages(packages, params) {
  const selected = matchingPackages(packages, params);
  const pages = Math.max(1, Math.ceil(selected.length / PAGE_SIZE));
  const requested = Number(params.get('page') || 1);
  const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  return {total: selected.length, pages, page, items: selected.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)};
}

// An equal chance for each item the parameters select, or nothing when none is. `random` is in [0, 1).
export function pullFromOven(packages, params, random) {
  const selected = matchingPackages(packages, params);
  return selected.length ? selected[Math.floor(random * selected.length)] : null;
}
