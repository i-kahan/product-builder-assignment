import { ANSWERS, STATUS_LABELS, answerCase, historyLines } from './cases.js';
import { checkPrice, decide, israelTime, shouldReplace } from './rules.js';
import { SAMPLE_CASES, SAMPLE_RULES, TENANT_APARTMENT } from './sample.js';

const LANDLORD = 'Dana';
const TENANT = 'Noa';
const RULES_KEY = 'standing-approval-rules-v3';
const CASES_KEY = 'standing-approval-cases-v1';
const LIVE = 'live';
const VISITOR_KEY = 'standing-approval-ai-key';
const EXAMPLES = [
  "There's a leak.",
  'The boiler is leaking a little.',
  'Water is coming through the ceiling from the neighbor upstairs!!',
];

const $ = (id) => document.getElementById(id);
const money = (amount) => `₪${amount.toLocaleString('en-US')}`;

let rules = loadSaved(RULES_KEY, SAMPLE_RULES);
let cases = loadSaved(CASES_KEY, SAMPLE_CASES);
let selectedCase = cases[0].id;
let matchedReport = null;
let state;

function loadSaved(key, sample) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? structuredClone(sample);
  } catch {
    return structuredClone(sample);
  }
}

/** Builds an element. Text always goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== ''));
  return node;
}

const button = (label, onclick, className = '') => el('button', { type: 'button', textContent: label, onclick, className });

function show(feed, node) {
  $(feed).append(node);
  $(feed).scrollTop = $(feed).scrollHeight;
  return node;
}

function say(text, from = 'bot') {
  state.conversation.push({ from: from === 'me' ? 'tenant' : 'assistant', text });
  return show('tenant-feed', el('div', { className: `bubble ${from}`, dir: 'auto', textContent: text }));
}

/** Mirrors the case on the phones in the list of all repairs. */
function track(note, status = 'open') {
  state.status = status;
  state.log.push(note);
  renderInbox();
}

function landlordCard(kind, title, ...children) {
  // An urgent case without an approved amount waits for the landlord too.
  const waiting = kind === 'ask' || (kind === 'urgent' && !state.decision.cap);
  track(title, waiting ? 'ask' : 'open');
  return show('landlord-feed', el('article', { className: `card ${kind}` }, el('h3', { textContent: title }), ...children));
}

const para = (text, className = '') => (text ? el('p', { textContent: text, className, dir: 'auto' }) : null);

async function ask(task, input) {
  const visitorKey = sessionStorage.getItem(VISITOR_KEY);
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(visitorKey && { 'x-visitor-key': visitorKey }) },
    body: JSON.stringify({ task, input }),
  });
  const body = await response.json();
  if (!response.ok) throw Object.assign(new Error(body.error), { needsKey: body.needsKey });
  return body;
}

/** Sends a decision in the tenant's language. Falls back to English if a fact got lost. */
async function tell(message, facts = []) {
  const current = state;
  let text = message;
  try {
    const tenantMessages = current.conversation.filter((m) => m.from === 'tenant').map((m) => m.text).slice(-3);
    const result = await ask('phrase', { message, tenant_messages: tenantMessages });
    const plain = result.message.replaceAll(',', '');
    if (facts.every((fact) => plain.includes(String(fact)))) text = result.message;
  } catch (error) {
    console.error(error);
  }
  if (current === state) say(text);
}

function setBusy(busy) {
  state.busy = busy;
  for (const control of document.querySelectorAll('#tenant-form button, #paste-form button')) control.disabled = busy;
  document.querySelector('.typing')?.remove();
  if (busy) show('tenant-feed', el('div', { className: 'bubble bot typing', textContent: 'Assistant is typing…' }));
}

function currentTime() {
  const value = $('clock').value;
  if (value === 'now') return israelTime(new Date());
  const [day, hour] = value.split(',').map(Number);
  return { day, hour };
}

async function receive(text) {
  if (!text.trim() || state.busy) return;
  document.querySelector('.examples')?.remove();
  document.querySelector('.empty')?.remove();
  say(text.trim(), 'me');
  await understand();
}

async function understand() {
  const current = state;
  $('tenant-action').replaceChildren();
  setBusy(true);
  try {
    const report = await ask('understand', {
      conversation: current.conversation.slice(-20),
      clauses: rules.clauses,
      history: historyLines(cases, TENANT_APARTMENT),
      questions_already_asked: current.asked,
      case_closed: current.closed,
      current_report: current.report && {
        summary: current.report.english_summary,
        category: current.report.category,
        urgent: current.report.urgent,
        source: current.report.source,
        clause_id: current.report.clause_id,
        repeat: current.report.repeat,
      },
    });
    if (current !== state) return;
    await handleReport(report);
  } catch (error) {
    if (current !== state) return;
    console.error(error);
    showFailure(error);
  } finally {
    if (current === state) setBusy(false);
  }
}

function showFailure(error) {
  if (error.needsKey) {
    show('tenant-feed', el('div', { className: 'bubble error' },
      `${error.message} Add your own Anthropic key to continue. `,
      button('Add key', openKey), ' ',
      button('Try again', (event) => { event.target.parentElement.remove(); understand(); })));
    return;
  }
  const last = state.conversation.findLast((m) => m.from === 'tenant').text;
  show('tenant-feed', el('div', { className: 'bubble error' },
    'The assistant is not available right now. If anyone is in danger, call 100, 101 or 102. ',
    button('Try again', (event) => { event.target.parentElement.remove(); understand(); })));
  if (!state.failureShown) {
    landlordCard('ask', 'The assistant could not answer', para(`${TENANT} wrote: "${last}"`), para('Please call the tenant.'));
    state.failureShown = true;
  }
}

const decideReport = (report) => decide({
  category: report.category,
  urgent: report.urgent,
  source: report.source,
  clauseId: report.clause_id,
  repeat: report.repeat,
}, rules, currentTime());

/** Starts the next case in the same chat, from the tenant's latest message. */
async function startNextIncident() {
  closeOpenBox('Moved on to a new incident.');
  const previous = liveCase();
  // Its open question was closed with it, so it no longer waits for the landlord.
  if (previous.status === 'ask') previous.status = 'open';
  const earlier = [...state.earlier, { ...previous, id: `earlier-${state.earlier.length}` }];
  Object.assign(state, emptyCase(), {
    earlier,
    conversation: state.conversation.slice(-1),
  });
  show('landlord-feed', el('p', { className: 'muted', textContent: 'New incident' }));
  await understand();
}

async function handleReport(report) {
  if (report.new_incident && state.decision) {
    await startNextIncident();
    return;
  }
  showSafety(report.safety_steps);
  if (!report.is_repair && !state.decision) {
    say(report.reply);
    return;
  }
  const questions = report.urgent || state.asked || state.decision ? [] : report.questions.slice(0, 3);
  if (questions.length) {
    state.asked = true;
    say(report.reply);
    showQuestions(questions);
    landlordCard('', 'New report, details being collected', para(report.english_summary),
      para('The assistant is asking your tenant what is missing. Nothing for you to do. (Demo: answer on the tenant\'s phone.)', 'muted'));
    return;
  }
  const decision = decideReport(report);

  const price = report.quoted_price;
  if (state.decision) {
    const priceForLandlord = price > 0 && state.decision.type === 'landlord' && !state.landlordAnswered;
    const replace = !state.closed
      && (priceForLandlord || shouldReplace(state.decision, decision, state.landlordAnswered));
    if (!replace) {
      say(report.reply);
      if (price > 0 && state.limit > 0 && !state.closed) await handleQuote(price);
      else showTenantAction();
      return;
    }
    // Never lower an amount the landlord already approved by hand.
    if (state.landlordAnswered) decision.cap = Math.max(decision.cap, state.limit);
  }
  const updated = Boolean(state.decision);
  state.decision = decision;
  state.report = report;
  matchedReport = report;
  renderMatch();
  await announce(updated);
  if (price > 0 && state.limit > 0) await handleQuote(price);
}

function showSafety(steps) {
  if (!steps.length) return;
  const key = steps.join('|');
  if (state.safetyShown === key) return;
  state.safetyShown = key;
  show('tenant-feed', el('div', { className: 'safety', dir: 'auto' },
    el('strong', { textContent: '⚠️' }), el('ul', {}, ...steps.map((step) => el('li', { textContent: step })))));
}

function showQuestions(questions) {
  const form = el('form', {});
  questions.forEach((question, index) => {
    const field = el('fieldset', { dir: 'auto' }, el('legend', { textContent: question.text }));
    if (question.options.length) {
      field.append(el('div', { className: 'options' }, ...[...question.options.slice(0, 4), 'Not sure'].map((option) => el('label', {},
        el('input', { type: 'radio', name: `q${index}`, value: option }), option))));
    } else {
      field.append(el('input', { name: `q${index}`, dir: 'auto', maxLength: 200, placeholder: 'Leave empty if not sure' }));
    }
    form.append(field);
  });
  form.append(el('button', { textContent: 'Send answers' }));
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    receive(questions.map((q, i) => `${q.text} ${data.get(`q${i}`)?.trim() || 'Not sure'}`).join('\n'));
  };
  $('tenant-action').replaceChildren(form);
}

const phoneOf = (contact) => (contact.self ? rules.landlordPhone : contact.phone);
const contactLine = (contact) => `${contact.self ? LANDLORD : contact.name}${phoneOf(contact) ? `, ${phoneOf(contact)}` : ''}`;

/** Only the newest question to the landlord can be answered. */
function closeOpenBox(text = 'Replaced by the newer update below.') {
  state.openBox?.replaceChildren(text);
  state.openBox = null;
}

function openBox(...children) {
  closeOpenBox();
  state.openBox = el('div', { className: 'actions' }, ...children);
  return state.openBox;
}

function answerBox(text) {
  state.openBox?.replaceChildren(text);
  state.openBox = null;
}

async function announce(updated) {
  closeOpenBox();
  if (updated) show('landlord-feed', el('p', { className: 'muted', textContent: `${TENANT} added something that changes the decision:` }));
  const { decision, report } = state;
  const { contact, clause, cap } = decision;
  state.limit = cap;
  const details = [
    para(report.english_summary),
    para(decision.reason, 'muted'),
    clause ? para(`Contract: "${clause.text}"`, 'muted') : null,
    report.quoted_price > 0 ? para(`Price quoted: ${money(report.quoted_price)}`) : null,
    report.repeat_note ? para(`Before: ${report.repeat_note}`) : null,
    report.landlord_tip ? para(`Tip: ${report.landlord_tip}`) : null,
  ];
  const handover = (who) => el('details', {}, el('summary', { textContent: `Message ready for ${who}` }),
    el('div', { className: 'handover', dir: 'auto', textContent: report.handover }),
    button('Copy', async (event) => {
      await navigator.clipboard.writeText(report.handover);
      event.target.textContent = 'Copied';
    }, 'secondary'));

  if (decision.type === 'committee') {
    const committee = rules.contacts.committee;
    if (decision.urgent) {
      landlordCard('urgent', 'Urgent: call the building committee now', ...details, para(contactLine(committee)),
        para('The committee must fix the source. You can still approve a technician to limit damage inside the apartment.'),
        approveControls('Approve'), handover('the committee'));
      await tell(`This is urgent and comes from the building. Call the building committee now: ${contactLine(committee)}. I alerted ${LANDLORD} too, and will tell you here if a technician is approved.`,
        [committee.phone]);
      return;
    }
    landlordCard('ok', 'Building committee, ₪0 for you', ...details,
      para(`To do: send this to your building committee (${contactLine(committee)}).`), handover('the committee'));
    await tell(`This looks like a building problem, so the building committee needs to fix it. ${LANDLORD} has a message ready to send them. Please don't pay a technician for it.`);
    return;
  }
  if (decision.type === 'tenant') {
    landlordCard(decision.urgent ? 'urgent' : 'ok', decision.urgent ? 'Urgent, tenant pays: check your apartment' : 'Tenant pays, ₪0 for you', ...details,
      para(decision.urgent
        ? `Your apartment may be at risk. Call ${TENANT} to make sure it is being handled.`
        : `${TENANT} was told, with the contract clause. Nothing for you to do.`),
      approveControls("I'll cover it anyway"));
    await tell(`${decision.urgent ? 'This is urgent, so please get someone now. ' : ''}By the rental contract, this one is for you to arrange and pay: "${clause.text}" If you think the cause is different, tell me what happened.${contact.self ? '' : ` If you need someone, ${LANDLORD} works with ${contactLine(contact)}.`}`);
    return;
  }
  if (decision.type === 'landlord') {
    landlordCard('ask', 'Needs your decision', ...details, approveControls('Approve'), handover('the technician'));
    await tell(`${LANDLORD} needs to decide on this one, and has everything you told me. Please don't book anyone yet. If it gets worse, write to me here right away.`);
    return;
  }

  const urgent = decision.type === 'urgent';
  const neighbour = report.source === 'neighbour';
  const wait = !urgent && decision.afterHours;
  const extra = [
    urgent && neighbour ? 'To do: contact the building committee and the neighbour. The repair at the source may be theirs to pay.' : '',
    urgent && !clause ? 'The contract does not cover this, so check who should pay in the end.' : '',
  ].filter(Boolean).map((line) => para(line));
  if (contact.self) {
    landlordCard('ask', urgent ? 'Urgent: your tenant is calling you' : 'You handle this one yourself', ...details, ...extra,
      para(urgent ? `If you don't answer, ${TENANT} may use a technician up to ${money(cap)}.` : 'Your rules say you do these repairs. Please set a time with your tenant.'),
      urgent ? null : approveControls('Send a technician instead'), handover('a technician'));
  } else {
    landlordCard(urgent ? 'urgent' : 'ok', `${urgent ? 'Urgent, approved' : 'Approved'} up to ${money(cap)}`, ...details, ...extra,
      para(`${TENANT} was told to call ${contact.name}${wait ? ' in working hours' : ''}. Nothing for you to do unless the price is higher.`),
      handover(contact.name));
  }

  if (contact.self && !urgent) {
    state.limit = 0;
    await tell(`${LANDLORD} fixes this kind of problem personally and has your details. Please set a time together. Don't book anyone else for now.`);
    return;
  }
  const neighbourLine = neighbour ? ' Also ask the neighbour to close their water now, and tell the building committee.' : '';
  await tell(urgent
    ? `This is urgent, so you don't need to wait for ${LANDLORD}. You are approved to spend up to ${money(cap)}. Call ${contactLine(contact)} now. If there is no answer, call any licensed technician.${neighbourLine} Ask for the price before work starts and write it below. Keep the receipt.`
    : `Approved: you can get this fixed for up to ${money(cap)}. ${wait ? `It can wait, so please call in working hours (Sunday to Thursday, ${rules.hours.start}:00-${rules.hours.end}:00) to avoid a higher price.` : ''} Call ${contactLine(contact)}. If they can't come, you may find another technician within the same limit. Ask for the price before work starts and write it below. Keep the receipt.`,
  [cap, phoneOf(contact)]);
  showTenantAction();
}

/** Lets the landlord approve an amount, once, or decline. */
function approveControls(label) {
  const current = state;
  const amount = el('input', { type: 'number', min: '1', value: String(state.report.quoted_price || rules.cap), ariaLabel: 'Approve up to, in shekels' });
  const box = openBox('Up to ₪', amount);
  box.append(button(label, async () => {
    const limit = Number(amount.value);
    if (current !== state || checkPrice(limit, Infinity) === 'invalid') return;
    answerBox(`You approved up to ${money(limit)}.`);
    track(`You approved up to ${money(limit)}`);
    state.limit = limit;
    state.landlordAnswered = true;
    const { contact } = state.decision;
    const who = contact.self ? 'Please find a technician' : `Call ${contactLine(contact)}. If they can't come, find another technician`;
    const cause = state.report.repeat ? ' This happened before, so ask them to find the cause and not only patch it.' : '';
    await tell(`${LANDLORD} approved this repair for up to ${money(limit)}. ${who} within this limit.${cause} Ask for the price before work starts and write it below. Keep the receipt.`,
      contact.self ? [limit] : [limit, contact.phone]);
    showTenantAction();
  }));
  if (label === 'Approve') {
    box.append(button("Don't approve", async () => {
      if (current !== state) return;
      answerBox('You did not approve it. Please contact your tenant.');
      state.limit = 0;
      state.landlordAnswered = true;
      $('tenant-action').replaceChildren();
      track('You did not approve it');
      await tell(`${LANDLORD} did not approve a technician for now and will contact you directly.`);
    }, 'secondary'));
  }
  return box;
}

function showTenantAction() {
  if (!state.limit || state.closed) return;
  const quote = el('input', { type: 'number', min: '1', step: 'any', required: true, ariaLabel: 'Quoted price in shekels' });
  const quoteForm = el('form', { className: 'actions' }, 'Quoted price ₪', quote, el('button', { textContent: 'Check price' }));
  quoteForm.onsubmit = (event) => { event.preventDefault(); handleQuote(Number(quote.value)); };
  const paid = el('input', { type: 'number', min: '1', step: 'any', required: true, ariaLabel: 'Amount paid in shekels' });
  const file = el('input', { type: 'file', accept: 'image/*,.pdf', required: true, ariaLabel: 'Receipt' });
  const receiptForm = el('form', { className: 'actions' }, 'Fixed. I paid ₪', paid, file, el('button', { textContent: 'Send receipt' }));
  receiptForm.onsubmit = (event) => { event.preventDefault(); handleReceipt(Number(paid.value), file.files[0]); };
  $('tenant-action').replaceChildren(el('h3', { textContent: `Approved up to ${money(state.limit)}` }), quoteForm, receiptForm);
}

async function handleQuote(price) {
  const current = state;
  const result = checkPrice(price, state.limit);
  if (result === 'invalid') return;
  if (result === 'ok') {
    await tell(`${money(price)} is within the limit. Go ahead, and keep the receipt.`, [price]);
    showTenantAction();
    return;
  }
  $('tenant-action').replaceChildren(el('p', { className: 'muted', textContent: `Waiting for ${LANDLORD} to answer about ${money(price)}.` }));
  const box = openBox();
  const answer = async (label, message, limit) => {
    if (current !== state) return;
    answerBox(label);
    track(label);
    state.limit = limit;
    state.landlordAnswered = true;
    await tell(message, [limit]);
    showTenantAction();
  };
  const { limit } = state;
  box.append(
    button(`Approve ${money(price)}`, () => answer(`You approved ${money(price)}.`, `${LANDLORD} approved ${money(price)}. Go ahead, and keep the receipt.`, price)),
    button('Get another quote', () => answer('You asked for another quote.', `${LANDLORD} did not approve ${money(price)}. Please get another quote. The limit is still ${money(limit)}.`, limit), 'secondary'),
  );
  landlordCard('ask', `Quote of ${money(price)} is over your limit`,
    para(`${TENANT} was quoted ${money(price)}. Your limit is ${money(limit)}. Nothing goes ahead above it until you answer.`), box);
  await tell(`${money(price)} is above the approved ${money(limit)}, so I asked ${LANDLORD}. Please don't agree to this price yet.`, [price, limit]);
}

async function handleReceipt(paid, file) {
  const current = state;
  if (checkPrice(paid, Infinity) === 'invalid') return;
  const { limit } = state;
  state.closed = true;
  $('tenant-action').replaceChildren();
  const url = URL.createObjectURL(file);
  const receipt = file.type.startsWith('image/')
    ? el('img', { src: url, alt: 'Receipt', className: 'receipt' })
    : el('a', { href: url, target: '_blank', textContent: file.name });
  const over = paid > limit;
  const box = openBox();
  const settle = (amount) => async () => {
    if (current !== state) return;
    answerBox(`Marked as reimbursed: ${money(amount)}. Case closed.`);
    state.cost = amount;
    track(`Reimbursed ${money(amount)}`, 'done');
    await tell(`${LANDLORD} marked ${money(amount)} as reimbursed. This case is closed. Thank you for taking care of it.`, [amount]);
  };
  box.append(button(`Mark ${money(paid)} as reimbursed`, settle(paid)));
  if (over) box.append(button(`Only the approved ${money(limit)}`, settle(limit), 'secondary'));
  landlordCard('ask', `Reimburse ${TENANT}: ${money(paid)}`,
    para(over ? `This is ${money(paid - limit)} above the approved ${money(limit)}.` : `Within the approved ${money(limit)}.`),
    receipt, para('Pay the tenant the way you usually do, then mark it here.', 'muted'), box);
  await tell(`Got it: ${money(paid)}, with the receipt. ${LANDLORD} will reimburse you${over ? ' after checking the amount above the limit' : ''}.`, [paid]);
}

const emptyCase = () => ({
  asked: false, decision: null, report: null, limit: 0, closed: false, landlordAnswered: false,
  openBox: null, safetyShown: '', log: [], status: 'open', cost: 0, earlier: [],
});

function start() {
  state = { conversation: [], busy: false, ...emptyCase() };
  $('tenant-action').replaceChildren();
  $('tenant-feed').replaceChildren(
    el('div', { className: 'bubble bot', textContent: `Hi ${TENANT}, something broke? Tell me what happened, in your own words.` }),
    el('div', { className: 'examples' }, el('span', { className: 'muted', textContent: 'Or try an example:' }),
      ...EXAMPLES.map((example) => button(example, () => receive(example)))),
  );
  $('landlord-feed').replaceChildren(el('p', { className: 'muted empty',
    textContent: `All quiet. Your rules: ${money(rules.cap)} for a normal repair, ${money(rules.urgentCap)} for an urgent one.` }));
  if (!cases.some((item) => item.id === selectedCase)) selectedCase = cases[0].id;
  setBusy(false);
  renderInbox();
}

function showView(name) {
  for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== name;
  for (const tab of document.querySelectorAll('[data-view]')) {
    if (tab.dataset.view === name) tab.setAttribute('aria-current', 'true');
    else tab.removeAttribute('aria-current');
  }
}

function liveCase() {
  if (!state.log.length) return null;
  return {
    id: LIVE,
    apartment: TENANT_APARTMENT,
    title: state.conversation.find((m) => m.from === 'tenant').text,
    outcome: state.log.at(-1),
    cost: state.cost,
    status: state.status,
    log: state.log,
  };
}

/** Everything reported in the chat since Start over, newest first. */
const phoneCases = () => [liveCase(), ...state.earlier.toReversed()].filter(Boolean);

function renderInbox() {
  renderCaseList();
  renderCaseDetail();
}

function renderCaseList() {
  const all = [...phoneCases(), ...cases];
  $('needs-you').textContent = all.filter((item) => item.status === 'ask').length || '';
  $('case-list').replaceChildren(...Object.entries(STATUS_LABELS).flatMap(([status, label]) => {
    const items = all.filter((item) => item.status === status);
    return items.length ? [el('h3', { textContent: label }), ...items.map(caseButton)] : [];
  }));
}

function caseButton(item) {
  const node = button('', () => { selectedCase = item.id; renderInbox(); }, 'case');
  node.append(
    el('span', {}, el('strong', { textContent: item.title, dir: 'auto' }),
      el('small', { textContent: `${item.log ? 'On the phones · ' : ''}${item.apartment} · ${item.outcome}` })),
    el('span', { textContent: money(item.cost) }),
  );
  if (item.id === selectedCase) node.setAttribute('aria-current', 'true');
  return node;
}

function saveCase(item) {
  cases = cases.map((other) => (other.id === item.id ? item : other));
  localStorage.setItem(CASES_KEY, JSON.stringify(cases));
}

function renderCaseDetail() {
  const reported = phoneCases().find((item) => item.id === selectedCase);
  if (reported) {
    $('case-detail').replaceChildren(
      el('h3', { textContent: reported.title, dir: 'auto' }),
      el('ol', {}, ...reported.log.map((note) => el('li', { textContent: note }))),
      button('Open on the phones', () => showView('phones')));
    return;
  }
  const item = cases.find((other) => other.id === selectedCase) ?? cases[0];
  const field = (label, control, key, read = (value) => value) => {
    // "input" and not "change": redrawing the list on blur would swallow a click on it.
    control.oninput = () => {
      if (!control.reportValidity()) return;
      const current = cases.find((other) => other.id === item.id);
      const change = { [key]: read(control.value) };
      // A status set by hand settles the open question, so its buttons go away.
      if (key === 'status') change.question = null;
      saveCase({ ...current, ...change });
      if (key === 'status') renderInbox();
      else renderCaseList();
    };
    return el('label', {}, label, control);
  };
  const textInput = (value) => el('input', { value, required: true, maxLength: 200, dir: 'auto' });
  const answers = (ANSWERS[item.question] ?? []).map((answer, index) => button(answer.label, () => {
    saveCase(answerCase(cases.find((other) => other.id === item.id), answer));
    renderInbox();
  }, index ? 'secondary' : ''));
  $('case-detail').replaceChildren(
    field('What broke', textInput(item.title), 'title'),
    field('What happened', textInput(item.outcome), 'outcome'),
    el('div', { className: 'grid' },
      field('Apartment', textInput(item.apartment), 'apartment'),
      field('When', textInput(item.when), 'when'),
      field('Cost ₪', el('input', { type: 'number', min: '0', step: 'any', required: true, value: item.cost }), 'cost', Number),
      field('Status', el('select', {}, ...Object.entries(STATUS_LABELS).map(([value, label]) => el('option', {
        value, textContent: label, selected: item.status === value,
      }))), 'status')),
    el('div', { className: 'actions' }, ...answers),
    item.apartment === TENANT_APARTMENT && item.status === 'done'
      ? para('The assistant compares new reports from this apartment with this repair, to spot a fault that keeps coming back.', 'muted') : '',
  );
}

async function testRules() {
  const submit = $('test-form').querySelector('button');
  submit.disabled = true;
  $('match').replaceChildren('Checking…');
  try {
    matchedReport = await ask('understand', {
      conversation: [{ from: 'tenant', text: $('test-input').value }],
      clauses: rules.clauses,
      history: historyLines(cases, TENANT_APARTMENT),
      questions_already_asked: true,
      case_closed: false,
      current_report: null,
    });
    renderMatch();
  } catch (error) {
    console.error(error);
    $('match').replaceChildren(error.needsKey ? `${error.message} Add your own with "AI key" above.` : 'The assistant is not available right now. Please try again.');
  } finally {
    submit.disabled = false;
  }
}

function outcomeTitle(decision) {
  if (decision.type === 'committee' && decision.urgent) return 'Urgent: building committee, and you are alerted';
  if (decision.type === 'committee') return 'Building committee handles it, ₪0 for you';
  if (decision.type === 'tenant' && decision.urgent) return 'Urgent: tenant pays, and you are alerted';
  if (decision.type === 'tenant') return 'Tenant pays, ₪0 for you';
  if (decision.type === 'landlord') return 'Asks you first';
  if (decision.type === 'urgent') return `Urgent, approved up to ${money(decision.cap)}. Call ${decision.contact.self ? 'you' : decision.contact.name} first`;
  if (decision.contact.self) return 'You handle this one yourself';
  return `Approved up to ${money(decision.cap)}. Call ${decision.contact.name}${decision.afterHours ? ' in working hours' : ''}`;
}

/** Marks the rules that decided the last report. Runs again on every edit, without asking the AI again. */
function renderMatch() {
  for (const row of document.querySelectorAll('#rules .hit')) row.classList.remove('hit');
  if (!matchedReport) {
    $('match').replaceChildren();
    return;
  }
  if (!matchedReport.is_repair) {
    $('match').replaceChildren('This does not look like a repair.');
    return;
  }
  const decision = decideReport(matchedReport);
  $('match').replaceChildren(el('strong', { textContent: outcomeTitle(decision) }),
    para(matchedReport.english_summary), para(decision.reason));
  const category = decision.type === 'committee' ? 'committee' : matchedReport.category;
  const contactKey = Object.hasOwn(rules.contacts, category) ? category : 'general';
  const hits = [
    decision.clause && `clause-${decision.clause.id}`,
    (decision.cap || decision.type === 'committee') && `contact-${contactKey}`,
    { approved: 'cap', urgent: 'urgentCap' }[decision.type],
  ];
  for (const row of document.querySelectorAll('#rules [data-rule]')) row.classList.toggle('hit', hits.includes(row.dataset.rule));
}

/** Fills the rule sheet with the current rules. */
function renderRules() {
  const form = $('rules-form');
  form.elements.landlordPhone.value = rules.landlordPhone;
  form.elements.cap.value = rules.cap;
  form.elements.urgentCap.value = rules.urgentCap;
  form.elements.start.value = rules.hours.start;
  form.elements.end.value = rules.hours.end;
  $('contacts').replaceChildren(...Object.entries(rules.contacts).map(([key, contact]) => ruleRow(`contact-${key}`, 'row',
    el('span', { textContent: contact.label }),
    el('input', { name: `name-${key}`, value: contact.name, required: true, ariaLabel: `${contact.label}: name` }),
    el('input', { name: `phone-${key}`, value: contact.phone, ariaLabel: `${contact.label}: phone` }),
    el('label', {}, el('input', { type: 'checkbox', name: `self-${key}`, checked: contact.self }), ' I do it'))));
  $('clauses').replaceChildren(...rules.clauses.map((clause) => ruleRow(`clause-${clause.id}`, 'clause',
    el('strong', { textContent: clause.title }),
    el('select', { name: `payer-${clause.id}`, ariaLabel: `Who pays: ${clause.title}` },
      ...[['landlord', 'I pay'], ['tenant', 'Tenant pays'], ['building', 'Building']].map(([value, label]) => el('option', {
        value, textContent: label, selected: clause.payer === value,
      }))),
    el('span', { className: 'muted', textContent: clause.text }))));
  renderMatch();
}

function ruleRow(rule, className, ...children) {
  const row = el('div', { className }, ...children);
  row.dataset.rule = rule;
  return row;
}

function saveRules() {
  if (!$('rules-form').reportValidity()) {
    $('saved').textContent = 'Not saved yet: fix the marked field.';
    return;
  }
  const data = new FormData($('rules-form'));
  rules.landlordPhone = data.get('landlordPhone');
  rules.cap = Number(data.get('cap'));
  rules.urgentCap = Number(data.get('urgentCap'));
  rules.hours = { start: Number(data.get('start')), end: Number(data.get('end')) };
  for (const [key, contact] of Object.entries(rules.contacts)) {
    contact.self = data.has(`self-${key}`);
    contact.name = data.get(`name-${key}`);
    contact.phone = data.get(`phone-${key}`);
  }
  for (const clause of rules.clauses) clause.payer = data.get(`payer-${clause.id}`);
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  $('saved').textContent = 'Saved.';
  renderMatch();
  if (!state.conversation.length) start();
}

function openKey() {
  $('key-input').value = sessionStorage.getItem(VISITOR_KEY) ?? '';
  $('key').showModal();
}

for (const [formId, inputId] of [['tenant-form', 'tenant-input'], ['paste-form', 'paste-input']]) {
  $(formId).onsubmit = (event) => {
    event.preventDefault();
    if (state.busy) return;
    const text = $(inputId).value;
    $(inputId).value = '';
    receive(text);
  };
}
// The feed shrinks when a form opens under it. Keep the latest message in view.
new ResizeObserver(() => { $('tenant-feed').scrollTop = $('tenant-feed').scrollHeight; }).observe($('tenant-feed'));
$('reset').onclick = start;
$('open-key').onclick = openKey;
$('key-cancel').onclick = () => $('key').close();
$('key-form').onsubmit = () => {
  const key = $('key-input').value.trim();
  if (key) sessionStorage.setItem(VISITOR_KEY, key);
  else sessionStorage.removeItem(VISITOR_KEY);
};
$('open-rules').onclick = () => showView('rules');
for (const tab of document.querySelectorAll('[data-view]')) tab.onclick = () => showView(tab.dataset.view);
$('clock').onchange = renderMatch;
$('test-form').onsubmit = (event) => { event.preventDefault(); testRules(); };
$('rules-form').onchange = saveRules;
$('rules-form').onsubmit = (event) => event.preventDefault();
$('restore').onclick = () => {
  rules = structuredClone(SAMPLE_RULES);
  renderRules();
  saveRules();
};
$('restore-cases').onclick = () => {
  cases = structuredClone(SAMPLE_CASES);
  localStorage.removeItem(CASES_KEY);
  if (!phoneCases().some((item) => item.id === selectedCase)) selectedCase = cases[0].id;
  renderInbox();
};
renderRules();
start();
